import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import {
  calculateInitialScore,
  DEFAULT_WEIGHTS,
  HousingCondition,
} from '../services/scoring.js';
import { RowDataPacket } from 'mysql2';

function createRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const FIRST_NAMES = [
  'Ahmad', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hendra', 'Indah', 'Joko',
  'Kartika', 'Lukman', 'Maya', 'Nanda', 'Oki', 'Putri', 'Rizky', 'Siti', 'Taufik', 'Wulan',
  'Yusuf', 'Zahra', 'Aditya', 'Bagas', 'Dian', 'Fitri', 'Galih', 'Hanifah', 'Ilham', 'Lestari',
];
const LAST_NAMES = [
  'Pratama', 'Santoso', 'Wijaya', 'Saputra', 'Kusuma', 'Permata', 'Hidayat', 'Nugroho',
  'Rahmawati', 'Setiawan', 'Susanto', 'Utami', 'Wahyudi', 'Puspita', 'Maulana', 'Ramadhani',
  'Handayani', 'Kurniawan', 'Fauzan', 'Laksmana',
];
const CLASSES = [
  'X IPA 1', 'X IPA 2', 'X IPS 1', 'X IPS 2',
  'XI IPA 1', 'XI IPA 2', 'XI IPS 1', 'XI IPS 2',
  'XII IPA 1', 'XII IPA 2', 'XII IPS 1', 'XII IPS 2',
];
const JOBS = [
  'Buruh Harian Lepas', 'Pedagang Kaki Lima', 'Petani', 'Pengemudi Ojek Online',
  'Asisten Rumah Tangga', 'Tukang Bangunan', 'Penjahit Rumahan', 'Karyawan Swasta',
  'Pegawai Honorer', 'Nelayan',
];
const STREETS = [
  'Jl. Melati No.', 'Jl. Kenanga Gang II No.', 'Jl. Flamboyan No.', 'Kp. Sukamaju RT 03/05 No.',
  'Jl. Merpati Barat No.', 'Jl. Cempaka Putih No.', 'Dusun Harapan Jaya No.', 'Jl. Anggrek No.',
];
const REASONS = [
  'Orang tua mengalami penurunan penghasilan dan memiliki tanggungan adik yang masih sekolah.',
  'Ayah bekerja serabutan dengan penghasilan tidak menentu, membutuhkan bantuan SPP dan buku.',
  'Keluarga memiliki SKTM dari kelurahan dan belum memiliki sumber pembiayaan pendidikan tetap.',
  'Ibu menjadi tulang punggung keluarga sejak tahun lalu, membutuhkan keringanan biaya sekolah.',
  'Biaya transportasi dan keperluan praktik sekolah memberatkan ekonomi keluarga.',
];

async function seed() {
  const conn = await pool.getConnection();
  try {
    console.log('Membersihkan data lama untuk seed yang konsisten...');
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    await conn.query('TRUNCATE TABLE audit_logs');
    await conn.query('TRUNCATE TABLE application_documents');
    await conn.query('TRUNCATE TABLE applications');
    await conn.query('TRUNCATE TABLE users');
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    const passwordHash = await bcrypt.hash('Demo1234!', 10);

    const demoUsers = [
      ['siswa@sekolah.sch.id', passwordHash, 'Rizky Pratama (Siswa)', 'SISWA', '0081000001'],
      ['siswa.baru@sekolah.sch.id', passwordHash, 'Nanda Kusuma (Siswa Baru)', 'SISWA', '0081999999'],
      ['operator@sekolah.sch.id', passwordHash, 'Siti Rahmawati, S.Pd (Operator)', 'OPERATOR', null],
      ['asesor@sekolah.sch.id', passwordHash, 'Drs. Hendra Wijaya (Asesor)', 'ASESOR', null],
      ['kepsek@sekolah.sch.id', passwordHash, 'Dra. Kartika Utami, M.Pd (Kepala Sekolah)', 'KEPALA_SEKOLAH', null],
    ];

    for (const u of demoUsers) {
      await conn.query(
        'INSERT INTO users (email, password_hash, full_name, role, nisn) VALUES (?, ?, ?, ?, ?)',
        u
      );
    }

    const [userRows] = await conn.query<RowDataPacket[]>('SELECT id, email, role FROM users');
    const userMap = new Map(userRows.map((r) => [String(r.email), Number(r.id)]));
    const siswaId = userMap.get('siswa@sekolah.sch.id')!;
    const operatorId = userMap.get('operator@sekolah.sch.id')!;
    const asesorId = userMap.get('asesor@sekolah.sch.id')!;
    const kepsekId = userMap.get('kepsek@sekolah.sch.id')!;

    await conn.query(
      `INSERT INTO scoring_weights (id, weight_income, weight_sktm, weight_dependents, weight_housing, weight_academic, survey_threshold, updated_by)
       VALUES (1, 35, 25, 15, 15, 10, 65, ?)
       ON DUPLICATE KEY UPDATE weight_income = 35, weight_sktm = 25, weight_dependents = 15, weight_housing = 15, weight_academic = 10, survey_threshold = 65`,
      [kepsekId]
    );

    const rng = createRng(20261214);
    const TOTAL_STUDENTS = 1050;
    const housingOptions: HousingCondition[] = [
      'TIDAK_LAYAK_SEWA',
      'SEMI_PERMANEN',
      'SEDERHANA_LAYAK',
      'MILIK_SENDIRI_BAIK',
    ];
    const vaOptions = [450, 900, 1300, 2200];

    const appValues: unknown[][] = [];

    for (let i = 1; i <= TOTAL_STUDENTS; i++) {
      const isPrimaryDemoStudent = i === 1;
      const nisn = isPrimaryDemoStudent
        ? '0081000001'
        : `0081${String(i).padStart(6, '0')}`;
      const studentName = isPrimaryDemoStudent
        ? 'Rizky Pratama'
        : `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
      const className = isPrimaryDemoStudent
        ? 'XI IPA 1'
        : CLASSES[Math.floor(rng() * CLASSES.length)];

      // Weighted realistic economic distribution
      const tier = rng();
      const monthlyIncome = isPrimaryDemoStudent
        ? 1150000
        : tier < 0.38
          ? Math.round((600 + rng() * 900)) * 1000
          : tier < 0.72
            ? Math.round((1500 + rng() * 1400)) * 1000
            : Math.round((2900 + rng() * 2600)) * 1000;

      const hasSktm = isPrimaryDemoStudent ? true : rng() < (monthlyIncome <= 2200000 ? 0.82 : 0.25);
      const hasKipDtks = isPrimaryDemoStudent ? true : rng() < (monthlyIncome <= 2000000 ? 0.65 : 0.15);
      const dependentsCount = isPrimaryDemoStudent ? 4 : 1 + Math.floor(rng() * 5);
      const housingCondition = isPrimaryDemoStudent
        ? 'SEMI_PERMANEN'
        : monthlyIncome <= 1500000
          ? housingOptions[Math.floor(rng() * 2)]
          : housingOptions[1 + Math.floor(rng() * 3)];
      const electricityVa = isPrimaryDemoStudent
        ? 450
        : monthlyIncome <= 1800000
          ? vaOptions[Math.floor(rng() * 2)]
          : vaOptions[1 + Math.floor(rng() * 3)];
      const averageGrade = isPrimaryDemoStudent
        ? 88.5
        : Number((70 + rng() * 25).toFixed(2));
      const attendancePct = isPrimaryDemoStudent
        ? 97
        : Number((78 + rng() * 22).toFixed(2));

      const scoring = calculateInitialScore(
        {
          monthly_income: monthlyIncome,
          has_sktm: hasSktm,
          has_kip_dtks: hasKipDtks,
          dependents_count: dependentsCount,
          housing_condition: housingCondition,
          electricity_va: electricityVa,
          average_grade: averageGrade,
          attendance_pct: attendancePct,
        },
        DEFAULT_WEIGHTS
      );

      // Assign realistic pipeline stages across 1,050 applications
      let status: string = 'MENUNGGU_VERIFIKASI';
      let surveyDate: string | null = null;
      let surveyorName: string | null = null;
      let surveyHouseMatch: string | null = null;
      let surveyScore: number | null = null;
      let surveyNotes: string | null = null;
      let finalScore: number | null = null;
      let finalDecisionNotes: string | null = null;
      let verifiedBy: number | null = null;
      let assessedBy: number | null = null;
      let decidedBy: number | null = null;

      if (isPrimaryDemoStudent) {
        status = 'TERVERIFIKASI';
        verifiedBy = operatorId;
      } else {
        const stageRoll = rng();
        if (stageRoll < 0.22) {
          status = 'MENUNGGU_VERIFIKASI';
        } else if (stageRoll < 0.28) {
          status = 'PERLU_PERBAIKAN';
        } else if (stageRoll < 0.52) {
          status = 'TERVERIFIKASI';
          verifiedBy = operatorId;
        } else if (stageRoll < 0.72) {
          verifiedBy = operatorId;
          assessedBy = asesorId;
          status =
            scoring.initial_score >= 55 ? 'DIREKOMENDASIKAN_SURVEI' : 'TIDAK_LAYAK';
          if (status === 'TIDAK_LAYAK') decidedBy = kepsekId;
        } else if (stageRoll < 0.84) {
          verifiedBy = operatorId;
          assessedBy = asesorId;
          status = 'SURVEI_SELESAI';
          surveyDate = '2026-12-08';
          surveyorName = 'Tim Survei Sekolah';
          surveyHouseMatch = scoring.initial_score >= 70 ? 'SESUAI' : 'SEBAGIAN_SESUAI';
          surveyScore = Number((Math.min(98, Math.max(45, scoring.initial_score + (rng() * 14 - 7)))).toFixed(2));
          surveyNotes = 'Kondisi tempat tinggal dan tanggungan keluarga sesuai dengan dokumen SKTM.';
          finalScore = Number(((scoring.initial_score * 0.5) + (surveyScore * 0.5)).toFixed(2));
        } else {
          verifiedBy = operatorId;
          assessedBy = asesorId;
          decidedBy = kepsekId;
          surveyDate = '2026-12-05';
          surveyorName = 'Tim Survei Sekolah';
          surveyHouseMatch = scoring.initial_score >= 65 ? 'SESUAI' : 'TIDAK_SESUAI';
          surveyScore = Number((Math.min(98, Math.max(35, scoring.initial_score + (rng() * 16 - 8)))).toFixed(2));
          surveyNotes = 'Hasil verifikasi lapangan telah dicatat oleh tim survei.';
          finalScore = Number(((scoring.initial_score * 0.5) + (surveyScore * 0.5)).toFixed(2));
          status = finalScore >= 65 ? 'LAYAK' : 'TIDAK_LAYAK';
          finalDecisionNotes =
            status === 'LAYAK'
              ? 'Memenuhi seluruh kriteria ekonomi dan hasil survei rumah.'
              : 'Kondisi ekonomi lapangan dinilai sudah mencukupi.';
        }
      }

      const regCode = `BANTUAN-2026-${String(i).padStart(4, '0')}`;
      const parentName = `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
      const parentJob = JOBS[Math.floor(rng() * JOBS.length)];
      const address = `${STREETS[Math.floor(rng() * STREETS.length)]} ${1 + Math.floor(rng() * 88)}, Kel. Sukamaju`;
      const phone = `0812${String(10000000 + i * 73).slice(0, 8)}`;
      const sktmNumber = hasSktm ? `470/${String(i).padStart(4, '0')}/SKTM/2026` : null;
      const reason = REASONS[Math.floor(rng() * REASONS.length)];
      const source = i % 3 === 0 ? 'IMPORT_CSV' : i % 5 === 0 ? 'INPUT_OPERATOR' : 'PORTAL_SISWA';

      appValues.push([
        regCode,
        isPrimaryDemoStudent ? siswaId : null,
        nisn,
        studentName,
        className,
        '2026/2027',
        phone,
        address,
        parentName,
        parentJob,
        monthlyIncome,
        dependentsCount,
        hasSktm ? 1 : 0,
        sktmNumber,
        hasKipDtks ? 1 : 0,
        housingCondition,
        electricityVa,
        averageGrade,
        attendancePct,
        reason,
        status,
        source,
        scoring.initial_score,
        JSON.stringify(scoring.score_breakdown),
        scoring.initial_recommendation,
        verifiedBy,
        assessedBy,
        surveyDate,
        surveyorName,
        surveyHouseMatch,
        surveyScore,
        surveyNotes,
        finalScore,
        finalDecisionNotes,
        decidedBy,
      ]);
    }

    const chunkSize = 250;
    for (let i = 0; i < appValues.length; i += chunkSize) {
      const chunk = appValues.slice(i, i + chunkSize);
      await conn.query(
        `INSERT INTO applications (
          registration_code, student_user_id, nisn, student_name, class_name, academic_year,
          phone, address, parent_name, parent_job, monthly_income, dependents_count,
          has_sktm, sktm_number, has_kip_dtks, housing_condition, electricity_va,
          average_grade, attendance_pct, reason, status, source,
          initial_score, score_breakdown, initial_recommendation,
          verified_by, assessed_by, survey_date, surveyor_name, survey_house_match,
          survey_score, survey_notes, final_score, final_decision_notes, decided_by
        ) VALUES ?`,
        [chunk]
      );
    }

    // Seed sample documents & audit logs for the first 30 applications for rich detail views
    const [sampleApps] = await conn.query<RowDataPacket[]>(
      'SELECT id, nisn, has_sktm, status, initial_score FROM applications ORDER BY id ASC LIMIT 30'
    );
    const docValues: unknown[][] = [];
    const auditValues: unknown[][] = [];
    for (const a of sampleApps) {
      if (a.has_sktm) {
        docValues.push([
          a.id,
          'SKTM',
          `SKTM_${a.nisn}.pdf`,
          `/simulated/SKTM_${a.nisn}.pdf`,
          'application/pdf',
          215400,
          a.status === 'MENUNGGU_VERIFIKASI' ? null : 1,
          a.status === 'MENUNGGU_VERIFIKASI' ? null : 'Dokumen SKTM terbaca jelas dan sesuai.',
        ]);
      }
      docValues.push([
        a.id,
        'KARTU_KELUARGA',
        `KK_${a.nisn}.pdf`,
        `/simulated/KK_${a.nisn}.pdf`,
        'application/pdf',
        312000,
        a.status === 'MENUNGGU_VERIFIKASI' ? null : 1,
        a.status === 'MENUNGGU_VERIFIKASI' ? null : 'Jumlah tanggungan sesuai KK.',
      ]);

      auditValues.push([
        a.id,
        operatorId,
        'Siti Rahmawati, S.Pd (Operator)',
        'OPERATOR',
        'INITIAL_SEED',
        null,
        a.status,
        `Data pengajuan terekam dengan skor awal otomatis ${a.initial_score}.`,
      ]);
    }

    await conn.query(
      `INSERT INTO application_documents (application_id, doc_type, file_name, file_path, mime_type, file_size, is_valid, verification_note)
       VALUES ?`,
      [docValues]
    );
    await conn.query(
      `INSERT INTO audit_logs (application_id, actor_id, actor_name, actor_role, action, from_status, to_status, notes)
       VALUES ?`,
      [auditValues]
    );

    console.log(`Seed selesai: 5 akun demo dan ${TOTAL_STUDENTS} pengajuan siswa berhasil dibuat.`);
  } finally {
    conn.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
