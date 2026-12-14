import { Router } from 'express';
import { z } from 'zod';
import { RowDataPacket } from 'mysql2';
import { pool } from '../db/pool.js';
import { authenticate, authorize, AuthRequest } from '../middleware/auth.js';
import { calculateInitialScore, HousingCondition, ScoringWeights } from '../services/scoring.js';

const router = Router();

const weightsSchema = z.object({
  weight_income: z.number().int().min(0).max(100),
  weight_sktm: z.number().int().min(0).max(100),
  weight_dependents: z.number().int().min(0).max(100),
  weight_housing: z.number().int().min(0).max(100),
  weight_academic: z.number().int().min(0).max(100),
  survey_threshold: z.number().int().min(30).max(95),
}).refine(
  (d) =>
    d.weight_income + d.weight_sktm + d.weight_dependents + d.weight_housing + d.weight_academic === 100,
  { message: 'Total seluruh bobot kriteria harus tepat 100%.' }
);

router.get('/', authenticate, async (_req, res) => {
  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT * FROM scoring_weights WHERE id = 1');
    res.json({ weights: rows[0] });
  } catch (err) {
    console.error('Get weights error:', err);
    res.status(500).json({ message: 'Gagal memuat konfigurasi bobot.' });
  }
});

router.put('/', authenticate, authorize('KEPALA_SEKOLAH', 'ASESOR'), async (req: AuthRequest, res) => {
  const parsed = weightsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message || 'Konfigurasi bobot tidak valid.',
    });
    return;
  }

  const w: ScoringWeights = parsed.data;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE scoring_weights
       SET weight_income = ?, weight_sktm = ?, weight_dependents = ?, weight_housing = ?, weight_academic = ?, survey_threshold = ?, updated_by = ?
       WHERE id = 1`,
      [
        w.weight_income,
        w.weight_sktm,
        w.weight_dependents,
        w.weight_housing,
        w.weight_academic,
        w.survey_threshold,
        req.user!.id,
      ]
    );

    // Recalculate initial scores across applications for consistency
    const [apps] = await conn.query<RowDataPacket[]>(
      `SELECT id, monthly_income, has_sktm, has_kip_dtks, dependents_count, housing_condition, electricity_va, average_grade, attendance_pct
       FROM applications`
    );

    for (const app of apps) {
      const result = calculateInitialScore(
        {
          monthly_income: Number(app.monthly_income),
          has_sktm: Boolean(app.has_sktm),
          has_kip_dtks: Boolean(app.has_kip_dtks),
          dependents_count: Number(app.dependents_count),
          housing_condition: app.housing_condition as HousingCondition,
          electricity_va: Number(app.electricity_va),
          average_grade: Number(app.average_grade),
          attendance_pct: Number(app.attendance_pct),
        },
        w
      );

      await conn.query(
        'UPDATE applications SET initial_score = ?, score_breakdown = ?, initial_recommendation = ? WHERE id = ?',
        [
          result.initial_score,
          JSON.stringify(result.score_breakdown),
          result.initial_recommendation,
          app.id,
        ]
      );
    }

    await conn.commit();
    res.json({
      message: `Bobot diperbarui dan ${apps.length} data pengajuan berhasil dihitung ulang.`,
      weights: w,
      recalculated: apps.length,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Update weights error:', err);
    res.status(500).json({ message: 'Gagal memperbarui bobot skoring.' });
  } finally {
    conn.release();
  }
});

export default router;
