import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../db/pool.js';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.js';
import {
  calculateInitialScore,
  DEFAULT_WEIGHTS,
  HousingCondition,
  ScoringWeights,
} from '../services/scoring.js';

const router = Router();

const uploadDir = path.resolve(process.cwd(), 'uploads');
const diskUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}-${safeName}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const applicationSchema = z.object({
  nisn: z.string().trim().min(5).max(20),
  student_name: z.string().trim().min(2).max(120),
  class_name: z.string().trim().min(1).max(30),
  academic_year: z.string().trim().min(4).max(20).default('2026/2027'),
  phone: z.string().trim().min(6).max(30),
  address: z.string().trim().min(5).max(500),
  parent_name: z.string().trim().min(2).max(120),
  parent_job: z.string().trim().min(2).max(100),
  monthly_income: z.coerce.number().int().min(0).max(100_000_000),
  dependents_count: z.coerce.number().int().min(1).max(20),
  has_sktm: z.coerce.boolean(),
  sktm_number: z.string().trim().max(80).optional().nullable(),
  has_kip_dtks: z.coerce.boolean().default(false),
  housing_condition: z.enum([
    'TIDAK_LAYAK_SEWA',
    'SEMI_PERMANEN',
    'SEDERHANA_LAYAK',
    'MILIK_SENDIRI_BAIK',
  ]),
  electricity_va: z.coerce.number().int().min(450).max(6600).default(900),
  average_grade: z.coerce.number().min(0).max(100),
  attendance_pct: z.coerce.number().min(0).max(100),
  reason: z.string().trim().min(5).max(1000),
  simulated_docs: z
    .array(
      z.object({
        doc_type: z.enum(['SKTM', 'KARTU_KELUARGA', 'SLIP_PENGHASILAN', 'FOTO_RUMAH', 'LAINNYA']),
        file_name: z.string().min(1).max(255),
      })
    )
    .optional(),
});

async function getCurrentWeights(): Promise<ScoringWeights> {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM scoring_weights WHERE id = 1');
  if (rows.length === 0) return DEFAULT_WEIGHTS;
  const r = rows[0];
  return {
    weight_income: Number(r.weight_income),
    weight_sktm: Number(r.weight_sktm),
    weight_dependents: Number(r.weight_dependents),
    weight_housing: Number(r.weight_housing),
    weight_academic: Number(r.weight_academic),
    survey_threshold: Number(r.survey_threshold),
  };
}

async function addAuditLog(
  applicationId: number,
  user: { id: number; full_name: string; role: string },
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  notes: string | null
) {
  await pool.query(
    `INSERT INTO audit_logs (application_id, actor_id, actor_name, actor_role, action, from_status, to_status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [applicationId, user.id, user.full_name, user.role, action, fromStatus, toStatus, notes]
  );
}

router.get(
  '/stats',
  authenticate,
  authorize('OPERATOR', 'ASESOR', 'KEPALA_SEKOLAH'),
  async (_req, res) => {
    try {
      const [statusRows] = await pool.query<RowDataPacket[]>(
        'SELECT status, COUNT(*) as count FROM applications GROUP BY status'
      );
      const [recRows] = await pool.query<RowDataPacket[]>(
        'SELECT initial_recommendation, COUNT(*) as count FROM applications GROUP BY initial_recommendation'
      );
      const [summaryRows] = await pool.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) as total,
           ROUND(AVG(initial_score), 2) as avg_initial_score,
           SUM(CASE WHEN has_sktm = 1 THEN 1 ELSE 0 END) as sktm_count,
           SUM(CASE WHEN has_kip_dtks = 1 THEN 1 ELSE 0 END) as kip_count
         FROM applications`
      );
      const [classRows] = await pool.query<RowDataPacket[]>(
        `SELECT class_name, COUNT(*) as count, ROUND(AVG(initial_score), 1) as avg_score
         FROM applications
         GROUP BY class_name
         ORDER BY count DESC
         LIMIT 8`
      );

      const statusCounts: Record<string, number> = {};
      for (const r of statusRows) statusCounts[String(r.status)] = Number(r.count);

      const recommendationCounts: Record<string, number> = {};
      for (const r of recRows)
        recommendationCounts[String(r.initial_recommendation)] = Number(r.count);

      res.json({
        summary: summaryRows[0],
        statusCounts,
        recommendationCounts,
        topClasses: classRows,
      });
    } catch (err) {
      console.error('Stats error:', err);
      res.status(500).json({ message: 'Gagal memuat statistik pengajuan.' });
    }
  }
);

router.get(
  '/export',
  authenticate,
  authorize('OPERATOR', 'ASESOR', 'KEPALA_SEKOLAH'),
  async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const recommendation =
        typeof req.query.recommendation === 'string' ? req.query.recommendation : '';

      const conditions: string[] = [];
      const params: unknown[] = [];
      if (status) {
        conditions.push('status = ?');
        params.push(status);
      }
      if (recommendation) {
        conditions.push('initial_recommendation = ?');
        params.push(recommendation);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT registration_code, nisn, student_name, class_name, parent_name, monthly_income,
                dependents_count, has_sktm, has_kip_dtks, housing_condition, electricity_va,
                average_grade, attendance_pct, initial_score, initial_recommendation,
                survey_score, final_score, status
         FROM applications ${whereClause}
         ORDER BY initial_score DESC, id ASC`,
        params
      );

      const header = [
        'Kode Registrasi',
        'NISN',
        'Nama Siswa',
        'Kelas',
        'Nama Orang Tua',
        'Penghasilan Bulanan',
        'Tanggungan',
        'SKTM',
        'KIP/DTKS',
        'Kondisi Rumah',
        'Listrik (VA)',
        'Rata-rata Rapor',
        'Presensi (%)',
        'Skor Awal',
        'Rekomendasi Awal',
        'Skor Survei',
        'Skor Akhir',
        'Status',
      ];

      const escapeCsv = (v: unknown) => {
        const s = v === null || v === undefined ? '' : String(v);
        return `"${s.replace(/"/g, '""')}"`;
      };

      const lines = [
        header.join(','),
        ...rows.map((r) =>
          [
            r.registration_code,
            r.nisn,
            r.student_name,
            r.class_name,
            r.parent_name,
            r.monthly_income,
            r.dependents_count,
            r.has_sktm ? 'Ya' : 'Tidak',
            r.has_kip_dtks ? 'Ya' : 'Tidak',
            r.housing_condition,
            r.electricity_va,
            r.average_grade,
            r.attendance_pct,
            r.initial_score,
            r.initial_recommendation,
            r.survey_score ?? '',
            r.final_score ?? '',
            r.status,
          ]
            .map(escapeCsv)
            .join(',')
        ),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="data-bantuan-siswa.csv"');
      res.send(lines.join('\n'));
    } catch (err) {
      console.error('Export error:', err);
      res.status(500).json({ message: 'Gagal mengekspor data CSV.' });
    }
  }
);

router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const recommendation =
      typeof req.query.recommendation === 'string' ? req.query.recommendation.trim() : '';
    const className = typeof req.query.class_name === 'string' ? req.query.class_name.trim() : '';
    const hasSktm = typeof req.query.has_sktm === 'string' ? req.query.has_sktm : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'score_desc';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (req.user!.role === 'SISWA') {
      if (req.user!.nisn) {
        conditions.push('(student_user_id = ? OR nisn = ?)');
        params.push(req.user!.id, req.user!.nisn);
      } else {
        conditions.push('student_user_id = ?');
        params.push(req.user!.id);
      }
    }

    if (search) {
      conditions.push(
        '(nisn LIKE ? OR student_name LIKE ? OR registration_code LIKE ? OR parent_name LIKE ?)'
      );
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (recommendation) {
      conditions.push('initial_recommendation = ?');
      params.push(recommendation);
    }
    if (className) {
      conditions.push('class_name = ?');
      params.push(className);
    }
    if (hasSktm === '1' || hasSktm === 'true') {
      conditions.push('has_sktm = 1');
    } else if (hasSktm === '0' || hasSktm === 'false') {
      conditions.push('has_sktm = 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderBy = 'initial_score DESC, id DESC';
    if (sort === 'score_asc') orderBy = 'initial_score ASC, id DESC';
    else if (sort === 'newest') orderBy = 'created_at DESC, id DESC';
    else if (sort === 'oldest') orderBy = 'created_at ASC, id ASC';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) as total FROM applications ${whereClause}`,
      params
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, registration_code, student_user_id, nisn, student_name, class_name, academic_year,
              parent_name, monthly_income, dependents_count, has_sktm, sktm_number, has_kip_dtks,
              housing_condition, electricity_va, average_grade, attendance_pct, status, source,
              initial_score, score_breakdown, initial_recommendation, survey_score, final_score,
              created_at, updated_at
       FROM applications
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const parsedRows = rows.map((r) => ({
      ...r,
      has_sktm: Boolean(r.has_sktm),
      has_kip_dtks: Boolean(r.has_kip_dtks),
      score_breakdown:
        typeof r.score_breakdown === 'string'
          ? JSON.parse(r.score_breakdown)
          : r.score_breakdown,
    }));

    res.json({
      data: parsedRows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('List applications error:', err);
    res.status(500).json({ message: 'Gagal memuat daftar pengajuan.' });
  }
});

router.get('/:id', authenticate, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: 'ID pengajuan tidak valid.' });
    return;
  }

  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM applications WHERE id = ? LIMIT 1', [
      id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({ message: 'Data pengajuan tidak ditemukan.' });
      return;
    }

    const app = rows[0];
    if (
      req.user!.role === 'SISWA' &&
      app.student_user_id !== req.user!.id &&
      app.nisn !== req.user!.nisn
    ) {
      res.status(403).json({ message: 'Anda tidak memiliki akses ke pengajuan ini.' });
      return;
    }

    const [docs] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM application_documents WHERE application_id = ? ORDER BY id ASC',
      [id]
    );
    const [logs] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM audit_logs WHERE application_id = ? ORDER BY created_at DESC, id DESC',
      [id]
    );

    res.json({
      application: {
        ...app,
        has_sktm: Boolean(app.has_sktm),
        has_kip_dtks: Boolean(app.has_kip_dtks),
        score_breakdown:
          typeof app.score_breakdown === 'string'
            ? JSON.parse(app.score_breakdown)
            : app.score_breakdown,
      },
      documents: docs.map((d) => ({
        ...d,
        is_valid: d.is_valid === null ? null : Boolean(d.is_valid),
      })),
      auditLogs: logs,
    });
  } catch (err) {
    console.error('Get application detail error:', err);
    res.status(500).json({ message: 'Gagal memuat detail pengajuan.' });
  }
});

router.post('/', authenticate, authorize('SISWA', 'OPERATOR'), async (req: AuthRequest, res) => {
  const parsed = applicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: 'Data pengajuan tidak lengkap atau tidak valid.',
      errors: parsed.error.flatten(),
    });
    return;
  }

  const data = parsed.data;
  try {
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM applications WHERE nisn = ? AND academic_year = ? LIMIT 1',
      [data.nisn, data.academic_year]
    );
    if (existing.length > 0) {
      res.status(409).json({
        message: `NISN ${data.nisn} sudah terdaftar pada tahun ajaran ${data.academic_year}.`,
      });
      return;
    }

    const weights = await getCurrentWeights();
    const scoring = calculateInitialScore(
      {
        monthly_income: data.monthly_income,
        has_sktm: data.has_sktm,
        has_kip_dtks: data.has_kip_dtks,
        dependents_count: data.dependents_count,
        housing_condition: data.housing_condition as HousingCondition,
        electricity_va: data.electricity_va,
        average_grade: data.average_grade,
        attendance_pct: data.attendance_pct,
      },
      weights
    );

    const [maxRow] = await pool.query<RowDataPacket[]>('SELECT COALESCE(MAX(id), 0) + 1 as nextId FROM applications');
    const seq = String(Number(maxRow[0].nextId)).padStart(4, '0');
    const regCode = `BANTUAN-2026-${seq}`;

    const source = req.user!.role === 'SISWA' ? 'PORTAL_SISWA' : 'INPUT_OPERATOR';
    const studentUserId = req.user!.role === 'SISWA' ? req.user!.id : null;

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO applications (
        registration_code, student_user_id, nisn, student_name, class_name, academic_year,
        phone, address, parent_name, parent_job, monthly_income, dependents_count,
        has_sktm, sktm_number, has_kip_dtks, housing_condition, electricity_va,
        average_grade, attendance_pct, reason, status, source,
        initial_score, score_breakdown, initial_recommendation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        regCode,
        studentUserId,
        data.nisn,
        data.student_name,
        data.class_name,
        data.academic_year,
        data.phone,
        data.address,
        data.parent_name,
        data.parent_job,
        data.monthly_income,
        data.dependents_count,
        data.has_sktm ? 1 : 0,
        data.sktm_number || null,
        data.has_kip_dtks ? 1 : 0,
        data.housing_condition,
        data.electricity_va,
        data.average_grade,
        data.attendance_pct,
        data.reason,
        'MENUNGGU_VERIFIKASI',
        source,
        scoring.initial_score,
        JSON.stringify(scoring.score_breakdown),
        scoring.initial_recommendation,
      ]
    );

    const appId = result.insertId;

    const docsToInsert = data.simulated_docs && data.simulated_docs.length > 0
      ? data.simulated_docs
      : data.has_sktm
        ? [
            { doc_type: 'SKTM', file_name: `SKTM_${data.nisn}.pdf` },
            { doc_type: 'KARTU_KELUARGA', file_name: `KK_${data.nisn}.pdf` },
          ]
        : [{ doc_type: 'KARTU_KELUARGA', file_name: `KK_${data.nisn}.pdf` }];

    for (const d of docsToInsert) {
      await pool.query(
        `INSERT INTO application_documents (application_id, doc_type, file_name, file_path, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [appId, d.doc_type, d.file_name, `/simulated/${d.file_name}`, 'application/pdf', 245760]
      );
    }

    await addAuditLog(
      appId,
      req.user!,
      'CREATE_APPLICATION',
      null,
      'MENUNGGU_VERIFIKASI',
      `Pengajuan baru (${regCode}) dibuat melalui ${source}. Skor awal otomatis: ${scoring.initial_score}.`
    );

    res.status(201).json({
      message: 'Pengajuan bantuan berhasil dikirim dan dinilai secara otomatis.',
      id: appId,
      registration_code: regCode,
      initial_score: scoring.initial_score,
      initial_recommendation: scoring.initial_recommendation,
    });
  } catch (err) {
    console.error('Create application error:', err);
    res.status(500).json({ message: 'Gagal menyimpan pengajuan bantuan.' });
  }
});

router.put('/:id', authenticate, authorize('SISWA', 'OPERATOR'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = applicationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Data pembaruan tidak valid.', errors: parsed.error.flatten() });
    return;
  }

  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM applications WHERE id = ? LIMIT 1', [
      id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
      return;
    }

    const existing = rows[0];
    if (
      req.user!.role === 'SISWA' &&
      existing.student_user_id !== req.user!.id &&
      existing.nisn !== req.user!.nisn
    ) {
      res.status(403).json({ message: 'Tidak diizinkan mengubah pengajuan siswa lain.' });
      return;
    }

    if (
      req.user!.role === 'SISWA' &&
      !['MENUNGGU_VERIFIKASI', 'PERLU_PERBAIKAN'].includes(existing.status)
    ) {
      res.status(400).json({
        message: 'Pengajuan yang sudah diverifikasi atau diproses tidak dapat diubah oleh siswa.',
      });
      return;
    }

    const data = parsed.data;
    const weights = await getCurrentWeights();
    const scoring = calculateInitialScore(
      {
        monthly_income: data.monthly_income,
        has_sktm: data.has_sktm,
        has_kip_dtks: data.has_kip_dtks,
        dependents_count: data.dependents_count,
        housing_condition: data.housing_condition as HousingCondition,
        electricity_va: data.electricity_va,
        average_grade: data.average_grade,
        attendance_pct: data.attendance_pct,
      },
      weights
    );

    const nextStatus =
      existing.status === 'PERLU_PERBAIKAN' ? 'MENUNGGU_VERIFIKASI' : existing.status;

    await pool.query(
      `UPDATE applications SET
        student_name = ?, class_name = ?, phone = ?, address = ?, parent_name = ?, parent_job = ?,
        monthly_income = ?, dependents_count = ?, has_sktm = ?, sktm_number = ?, has_kip_dtks = ?,
        housing_condition = ?, electricity_va = ?, average_grade = ?, attendance_pct = ?, reason = ?,
        status = ?, initial_score = ?, score_breakdown = ?, initial_recommendation = ?
       WHERE id = ?`,
      [
        data.student_name,
        data.class_name,
        data.phone,
        data.address,
        data.parent_name,
        data.parent_job,
        data.monthly_income,
        data.dependents_count,
        data.has_sktm ? 1 : 0,
        data.sktm_number || null,
        data.has_kip_dtks ? 1 : 0,
        data.housing_condition,
        data.electricity_va,
        data.average_grade,
        data.attendance_pct,
        data.reason,
        nextStatus,
        scoring.initial_score,
        JSON.stringify(scoring.score_breakdown),
        scoring.initial_recommendation,
        id,
      ]
    );

    await addAuditLog(
      id,
      req.user!,
      'UPDATE_APPLICATION',
      existing.status,
      nextStatus,
      `Data pengajuan diperbarui. Skor awal diperbarui menjadi ${scoring.initial_score}.`
    );

    res.json({
      message: 'Data pengajuan berhasil diperbarui.',
      initial_score: scoring.initial_score,
      status: nextStatus,
    });
  } catch (err) {
    console.error('Update application error:', err);
    res.status(500).json({ message: 'Gagal memperbarui pengajuan.' });
  }
});

router.post(
  '/:id/documents',
  authenticate,
  authorize('SISWA', 'OPERATOR'),
  diskUpload.single('file'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const docType = String(req.body.doc_type || 'SKTM');

    if (!req.file) {
      res.status(400).json({ message: 'File dokumen wajib diunggah.' });
      return;
    }

    try {
      const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM applications WHERE id = ? LIMIT 1', [
        id,
      ]);
      if (rows.length === 0) {
        res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
        return;
      }

      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO application_documents (application_id, doc_type, file_name, file_path, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          docType,
          req.file.originalname,
          `/uploads/${req.file.filename}`,
          req.file.mimetype,
          req.file.size,
        ]
      );

      res.status(201).json({
        message: 'Dokumen berhasil diunggah.',
        documentId: result.insertId,
        file_name: req.file.originalname,
      });
    } catch (err) {
      console.error('Upload doc error:', err);
      res.status(500).json({ message: 'Gagal mengunggah dokumen.' });
    }
  }
);

router.post(
  '/import-csv',
  authenticate,
  authorize('OPERATOR'),
  memoryUpload.single('file'),
  async (req: AuthRequest, res) => {
    const csvContent = req.file
      ? req.file.buffer.toString('utf-8')
      : typeof req.body?.csvText === 'string'
        ? req.body.csvText
        : '';

    if (!csvContent.trim()) {
      res.status(400).json({ message: 'File CSV atau teks CSV tidak boleh kosong.' });
      return;
    }

    let records: Record<string, string>[];
    try {
      records = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch {
      res.status(400).json({ message: 'Format CSV tidak valid. Pastikan header kolom sesuai template.' });
      return;
    }

    const weights = await getCurrentWeights();
    const errors: { row: number; nisn?: string; error: string }[] = [];
    let inserted = 0;
    let skipped = 0;

    const conn = await pool.getConnection();
    try {
      const [maxRow] = await conn.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(id), 0) as maxId FROM applications'
      );
      let nextSeq = Number(maxRow[0].maxId) + 1;

      for (let i = 0; i < records.length; i++) {
        const raw = records[i];
        const rowNum = i + 2;

        const mapped = applicationSchema.safeParse({
          nisn: raw.nisn,
          student_name: raw.student_name,
          class_name: raw.class_name,
          academic_year: raw.academic_year || '2026/2027',
          phone: raw.phone || '081200000000',
          address: raw.address || 'Alamat belum dilengkapi',
          parent_name: raw.parent_name,
          parent_job: raw.parent_job || 'Buruh / Pekerja Harian',
          monthly_income: raw.monthly_income,
          dependents_count: raw.dependents_count,
          has_sktm: ['1', 'true', 'ya', 'yes'].includes(String(raw.has_sktm || '').toLowerCase()),
          sktm_number: raw.sktm_number || null,
          has_kip_dtks: ['1', 'true', 'ya', 'yes'].includes(
            String(raw.has_kip_dtks || '').toLowerCase()
          ),
          housing_condition: raw.housing_condition || 'SEDERHANA_LAYAK',
          electricity_va: raw.electricity_va || 900,
          average_grade: raw.average_grade || 80,
          attendance_pct: raw.attendance_pct || 95,
          reason: raw.reason || 'Impor data pengajuan dari rekap operator.',
        });

        if (!mapped.success) {
          errors.push({
            row: rowNum,
            nisn: raw.nisn,
            error: mapped.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
          });
          continue;
        }

        const d = mapped.data;
        const [dup] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM applications WHERE nisn = ? AND academic_year = ? LIMIT 1',
          [d.nisn, d.academic_year]
        );
        if (dup.length > 0) {
          skipped++;
          errors.push({
            row: rowNum,
            nisn: d.nisn,
            error: 'Duplikat NISN pada tahun ajaran yang sama (dilewati).',
          });
          continue;
        }

        const scoring = calculateInitialScore(
          {
            monthly_income: d.monthly_income,
            has_sktm: d.has_sktm,
            has_kip_dtks: d.has_kip_dtks,
            dependents_count: d.dependents_count,
            housing_condition: d.housing_condition as HousingCondition,
            electricity_va: d.electricity_va,
            average_grade: d.average_grade,
            attendance_pct: d.attendance_pct,
          },
          weights
        );

        const regCode = `BANTUAN-2026-${String(nextSeq++).padStart(4, '0')}`;
        const [resIns] = await conn.query<ResultSetHeader>(
          `INSERT INTO applications (
            registration_code, nisn, student_name, class_name, academic_year,
            phone, address, parent_name, parent_job, monthly_income, dependents_count,
            has_sktm, sktm_number, has_kip_dtks, housing_condition, electricity_va,
            average_grade, attendance_pct, reason, status, source,
            initial_score, score_breakdown, initial_recommendation,
            verified_by, verified_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            regCode,
            d.nisn,
            d.student_name,
            d.class_name,
            d.academic_year,
            d.phone,
            d.address,
            d.parent_name,
            d.parent_job,
            d.monthly_income,
            d.dependents_count,
            d.has_sktm ? 1 : 0,
            d.sktm_number || null,
            d.has_kip_dtks ? 1 : 0,
            d.housing_condition,
            d.electricity_va,
            d.average_grade,
            d.attendance_pct,
            d.reason,
            'TERVERIFIKASI',
            'IMPORT_CSV',
            scoring.initial_score,
            JSON.stringify(scoring.score_breakdown),
            scoring.initial_recommendation,
            req.user!.id,
          ]
        );

        await conn.query(
          `INSERT INTO audit_logs (application_id, actor_id, actor_name, actor_role, action, from_status, to_status, notes)
           VALUES (?, ?, ?, ?, 'IMPORT_CSV', NULL, 'TERVERIFIKASI', ?)`,
          [
            resIns.insertId,
            req.user!.id,
            req.user!.full_name,
            req.user!.role,
            `Diimpor via CSV oleh operator. Skor awal otomatis: ${scoring.initial_score}.`,
          ]
        );
        inserted++;
      }

      res.json({
        message: `Impor selesai: ${inserted} berhasil masuk, ${skipped} duplikat dilewati, ${errors.length} catatan error.`,
        inserted,
        skipped,
        errors,
      });
    } catch (err) {
      console.error('CSV import error:', err);
      res.status(500).json({ message: 'Gagal memproses file CSV.' });
    } finally {
      conn.release();
    }
  }
);

router.patch('/:id/verify', authenticate, authorize('OPERATOR'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['TERVERIFIKASI', 'PERLU_PERBAIKAN']),
    operator_notes: z.string().trim().max(500).optional(),
    doc_validations: z
      .array(
        z.object({
          id: z.number().int(),
          is_valid: z.boolean(),
          verification_note: z.string().max(255).optional(),
        })
      )
      .optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Payload verifikasi tidak valid.' });
    return;
  }

  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT status FROM applications WHERE id = ? LIMIT 1', [
      id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
      return;
    }

    const fromStatus = rows[0].status;
    await pool.query(
      `UPDATE applications SET status = ?, operator_notes = ?, verified_by = ?, verified_at = NOW() WHERE id = ?`,
      [parsed.data.status, parsed.data.operator_notes || null, req.user!.id, id]
    );

    if (parsed.data.doc_validations) {
      for (const dv of parsed.data.doc_validations) {
        await pool.query(
          'UPDATE application_documents SET is_valid = ?, verification_note = ? WHERE id = ? AND application_id = ?',
          [dv.is_valid ? 1 : 0, dv.verification_note || null, dv.id, id]
        );
      }
    } else if (parsed.data.status === 'TERVERIFIKASI') {
      await pool.query(
        'UPDATE application_documents SET is_valid = 1 WHERE application_id = ? AND is_valid IS NULL',
        [id]
      );
    }

    await addAuditLog(
      id,
      req.user!,
      'OPERATOR_VERIFY',
      fromStatus,
      parsed.data.status,
      parsed.data.operator_notes || `Status diubah ke ${parsed.data.status} oleh operator.`
    );

    res.json({ message: 'Verifikasi operator berhasil disimpan.', status: parsed.data.status });
  } catch (err) {
    console.error('Verify error:', err);
    res.status(500).json({ message: 'Gagal menyimpan verifikasi.' });
  }
});

router.patch(
  '/bulk-recommend',
  authenticate,
  authorize('ASESOR', 'KEPALA_SEKOLAH'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      ids: z.array(z.number().int().positive()).min(1).max(200),
      notes: z.string().trim().max(500).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Pilih minimal 1 pengajuan yang valid.' });
      return;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const { ids, notes } = parsed.data;
      const placeholders = ids.map(() => '?').join(',');
      const [eligible] = await conn.query<RowDataPacket[]>(
        `SELECT id, status FROM applications WHERE id IN (${placeholders}) AND status = 'TERVERIFIKASI'`,
        ids
      );

      for (const row of eligible) {
        await conn.query(
          `UPDATE applications SET status = 'DIREKOMENDASIKAN_SURVEI', assessor_notes = COALESCE(?, assessor_notes), assessed_by = ?, assessed_at = NOW() WHERE id = ?`,
          [notes || 'Direkomendasikan massal ke tahap survei rumah.', req.user!.id, row.id]
        );
        await conn.query(
          `INSERT INTO audit_logs (application_id, actor_id, actor_name, actor_role, action, from_status, to_status, notes)
           VALUES (?, ?, ?, ?, 'BULK_RECOMMEND_SURVEY', ?, 'DIREKOMENDASIKAN_SURVEI', ?)`,
          [
            row.id,
            req.user!.id,
            req.user!.full_name,
            req.user!.role,
            row.status,
            notes || 'Direkomendasikan massal untuk survei rumah.',
          ]
        );
      }

      await conn.commit();
      res.json({
        message: `${eligible.length} pengajuan berstatus TERVERIFIKASI berhasil direkomendasikan ke survei rumah.`,
        updatedCount: eligible.length,
      });
    } catch (err) {
      await conn.rollback();
      console.error('Bulk recommend error:', err);
      res.status(500).json({ message: 'Gagal melakukan rekomendasi massal.' });
    } finally {
      conn.release();
    }
  }
);

router.patch('/:id/assess', authenticate, authorize('ASESOR'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['DIREKOMENDASIKAN_SURVEI', 'TIDAK_LAYAK', 'PERLU_PERBAIKAN']),
    assessor_notes: z.string().trim().min(3).max(500),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: 'Catatan asesor (minimal 3 karakter) dan status wajib diisi.' });
    return;
  }

  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT status FROM applications WHERE id = ? LIMIT 1', [
      id,
    ]);
    if (rows.length === 0) {
      res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
      return;
    }

    const fromStatus = rows[0].status;
    await pool.query(
      `UPDATE applications SET status = ?, assessor_notes = ?, assessed_by = ?, assessed_at = NOW() WHERE id = ?`,
      [parsed.data.status, parsed.data.assessor_notes, req.user!.id, id]
    );

    await addAuditLog(
      id,
      req.user!,
      'ASSESSOR_REVIEW',
      fromStatus,
      parsed.data.status,
      parsed.data.assessor_notes
    );

    res.json({ message: 'Penilaian asesor berhasil disimpan.', status: parsed.data.status });
  } catch (err) {
    console.error('Assess error:', err);
    res.status(500).json({ message: 'Gagal menyimpan penilaian asesor.' });
  }
});

router.patch(
  '/:id/survey',
  authenticate,
  authorize('ASESOR', 'KEPALA_SEKOLAH'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      survey_date: z.string().min(8),
      surveyor_name: z.string().trim().min(2).max(120),
      survey_house_match: z.enum(['SESUAI', 'SEBAGIAN_SESUAI', 'TIDAK_SESUAI']),
      survey_score: z.coerce.number().min(0).max(100),
      survey_notes: z.string().trim().min(3).max(800),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Data hasil survei rumah tidak lengkap.' });
      return;
    }

    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT status, initial_score FROM applications WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length === 0) {
        res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
        return;
      }

      const fromStatus = rows[0].status;
      const initialScore = Number(rows[0].initial_score);
      const finalScore = Number(((initialScore * 0.5) + (parsed.data.survey_score * 0.5)).toFixed(2));

      await pool.query(
        `UPDATE applications
         SET status = 'SURVEI_SELESAI', survey_date = ?, surveyor_name = ?, survey_house_match = ?,
             survey_score = ?, survey_notes = ?, final_score = ?
         WHERE id = ?`,
        [
          parsed.data.survey_date,
          parsed.data.surveyor_name,
          parsed.data.survey_house_match,
          parsed.data.survey_score,
          parsed.data.survey_notes,
          finalScore,
          id,
        ]
      );

      await addAuditLog(
        id,
        req.user!,
        'HOME_SURVEY_RECORDED',
        fromStatus,
        'SURVEI_SELESAI',
        `Survei oleh ${parsed.data.surveyor_name} (${parsed.data.survey_house_match}), Skor Survei: ${parsed.data.survey_score}, Skor Akhir: ${finalScore}.`
      );

      res.json({
        message: 'Hasil survei rumah berhasil dicatat.',
        status: 'SURVEI_SELESAI',
        final_score: finalScore,
      });
    } catch (err) {
      console.error('Survey error:', err);
      res.status(500).json({ message: 'Gagal menyimpan hasil survei rumah.' });
    }
  }
);

router.patch(
  '/:id/decide',
  authenticate,
  authorize('KEPALA_SEKOLAH'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['LAYAK', 'TIDAK_LAYAK']),
      final_decision_notes: z.string().trim().min(3).max(500),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Keputusan akhir dan catatan wajib diisi.' });
      return;
    }

    try {
      const [rows] = await pool.query<RowDataPacket[]>('SELECT status FROM applications WHERE id = ? LIMIT 1', [
        id,
      ]);
      if (rows.length === 0) {
        res.status(404).json({ message: 'Pengajuan tidak ditemukan.' });
        return;
      }

      const fromStatus = rows[0].status;
      await pool.query(
        `UPDATE applications SET status = ?, final_decision_notes = ?, decided_by = ?, decided_at = NOW() WHERE id = ?`,
        [parsed.data.status, parsed.data.final_decision_notes, req.user!.id, id]
      );

      await addAuditLog(
        id,
        req.user!,
        'FINAL_DECISION',
        fromStatus,
        parsed.data.status,
        parsed.data.final_decision_notes
      );

      res.json({ message: 'Keputusan kelayakan akhir berhasil ditetapkan.', status: parsed.data.status });
    } catch (err) {
      console.error('Decide error:', err);
      res.status(500).json({ message: 'Gagal menetapkan keputusan akhir.' });
    }
  }
);

export default router;
