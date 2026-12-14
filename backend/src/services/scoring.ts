export type HousingCondition =
  | 'TIDAK_LAYAK_SEWA'
  | 'SEMI_PERMANEN'
  | 'SEDERHANA_LAYAK'
  | 'MILIK_SENDIRI_BAIK';

export type InitialRecommendation =
  | 'PRIORITAS_TINGGI'
  | 'DIPERTIMBANGKAN'
  | 'TIDAK_MEMENUHI';

export interface ScoringWeights {
  weight_income: number;
  weight_sktm: number;
  weight_dependents: number;
  weight_housing: number;
  weight_academic: number;
  survey_threshold: number;
}

export interface ScoringInput {
  monthly_income: number;
  has_sktm: boolean;
  has_kip_dtks: boolean;
  dependents_count: number;
  housing_condition: HousingCondition;
  electricity_va: number;
  average_grade: number;
  attendance_pct: number;
}

export interface ScoreBreakdown {
  income: { rawScore: number; weighted: number; maxWeight: number; label: string };
  sktm: { rawScore: number; weighted: number; maxWeight: number; label: string };
  dependents: { rawScore: number; weighted: number; maxWeight: number; label: string };
  housing: { rawScore: number; weighted: number; maxWeight: number; label: string };
  academic: { rawScore: number; weighted: number; maxWeight: number; label: string };
}

export interface ScoringResult {
  initial_score: number;
  initial_recommendation: InitialRecommendation;
  score_breakdown: ScoreBreakdown;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  weight_income: 35,
  weight_sktm: 25,
  weight_dependents: 15,
  weight_housing: 15,
  weight_academic: 10,
  survey_threshold: 65,
};

function computeIncomeRatio(income: number): { ratio: number; label: string } {
  if (income <= 1_000_000) return { ratio: 1.0, label: '<= Rp 1.000.000 (Sangat Rendah)' };
  if (income <= 2_000_000) return { ratio: 0.85, label: 'Rp 1,01 - 2,00 Juta (Rendah)' };
  if (income <= 3_000_000) return { ratio: 0.65, label: 'Rp 2,01 - 3,00 Juta (Menengah Bawah)' };
  if (income <= 4_500_000) return { ratio: 0.35, label: 'Rp 3,01 - 4,50 Juta (Cukup)' };
  return { ratio: 0.1, label: '> Rp 4.500.000 (Mampu)' };
}

function computeSktmRatio(hasSktm: boolean, hasKipDtks: boolean): { ratio: number; label: string } {
  if (hasSktm && hasKipDtks) return { ratio: 1.0, label: 'SKTM + Terdaftar KIP/DTKS' };
  if (hasSktm) return { ratio: 0.8, label: 'Memiliki SKTM Valid' };
  if (hasKipDtks) return { ratio: 0.7, label: 'Terdaftar KIP/DTKS (Tanpa SKTM)' };
  return { ratio: 0.1, label: 'Tidak Ada SKTM / KIP / DTKS' };
}

function computeDependentsRatio(count: number): { ratio: number; label: string } {
  if (count >= 5) return { ratio: 1.0, label: `${count} orang (>= 5 tanggungan)` };
  if (count === 4) return { ratio: 0.85, label: '4 orang tanggungan' };
  if (count === 3) return { ratio: 0.65, label: '3 orang tanggungan' };
  if (count === 2) return { ratio: 0.4, label: '2 orang tanggungan' };
  return { ratio: 0.2, label: `${count} orang tanggungan` };
}

function computeHousingRatio(condition: HousingCondition, va: number): { ratio: number; label: string } {
  const condScore: Record<HousingCondition, number> = {
    TIDAK_LAYAK_SEWA: 1.0,
    SEMI_PERMANEN: 0.8,
    SEDERHANA_LAYAK: 0.5,
    MILIK_SENDIRI_BAIK: 0.15,
  };
  const vaFactor = va <= 450 ? 1.0 : va <= 900 ? 0.75 : va <= 1300 ? 0.45 : 0.15;
  const ratio = Math.min(1, condScore[condition] * 0.7 + vaFactor * 0.3);
  return {
    ratio: Number(ratio.toFixed(2)),
    label: `${condition.replace(/_/g, ' ')} / Listrik ${va} VA`,
  };
}

function computeAcademicRatio(avgGrade: number, attendancePct: number): { ratio: number; label: string } {
  const gradeNorm = Math.max(0, Math.min(1, (avgGrade - 60) / 35));
  const attNorm = Math.max(0, Math.min(1, (attendancePct - 70) / 30));
  const ratio = Number((gradeNorm * 0.6 + attNorm * 0.4).toFixed(2));
  return {
    ratio,
    label: `Rapor ${avgGrade.toFixed(1)} | Presensi ${attendancePct.toFixed(0)}%`,
  };
}

export function calculateInitialScore(
  input: ScoringInput,
  weights: ScoringWeights = DEFAULT_WEIGHTS
): ScoringResult {
  const inc = computeIncomeRatio(input.monthly_income);
  const sktm = computeSktmRatio(input.has_sktm, input.has_kip_dtks);
  const dep = computeDependentsRatio(input.dependents_count);
  const house = computeHousingRatio(input.housing_condition, input.electricity_va);
  const acad = computeAcademicRatio(input.average_grade, input.attendance_pct);

  const wInc = Number((inc.ratio * weights.weight_income).toFixed(2));
  const wSktm = Number((sktm.ratio * weights.weight_sktm).toFixed(2));
  const wDep = Number((dep.ratio * weights.weight_dependents).toFixed(2));
  const wHouse = Number((house.ratio * weights.weight_housing).toFixed(2));
  const wAcad = Number((acad.ratio * weights.weight_academic).toFixed(2));

  const total = Number((wInc + wSktm + wDep + wHouse + wAcad).toFixed(2));

  let recommendation: InitialRecommendation = 'TIDAK_MEMENUHI';
  if (total >= 75) {
    recommendation = 'PRIORITAS_TINGGI';
  } else if (total >= weights.survey_threshold) {
    recommendation = 'DIPERTIMBANGKAN';
  }

  return {
    initial_score: total,
    initial_recommendation: recommendation,
    score_breakdown: {
      income: {
        rawScore: Math.round(inc.ratio * 100),
        weighted: wInc,
        maxWeight: weights.weight_income,
        label: inc.label,
      },
      sktm: {
        rawScore: Math.round(sktm.ratio * 100),
        weighted: wSktm,
        maxWeight: weights.weight_sktm,
        label: sktm.label,
      },
      dependents: {
        rawScore: Math.round(dep.ratio * 100),
        weighted: wDep,
        maxWeight: weights.weight_dependents,
        label: dep.label,
      },
      housing: {
        rawScore: Math.round(house.ratio * 100),
        weighted: wHouse,
        maxWeight: weights.weight_housing,
        label: house.label,
      },
      academic: {
        rawScore: Math.round(acad.ratio * 100),
        weighted: wAcad,
        maxWeight: weights.weight_academic,
        label: acad.label,
      },
    },
  };
}
