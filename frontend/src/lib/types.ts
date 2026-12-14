export type UserRole = 'SISWA' | 'OPERATOR' | 'ASESOR' | 'KEPALA_SEKOLAH';

export type ApplicationStatus =
  | 'MENUNGGU_VERIFIKASI'
  | 'PERLU_PERBAIKAN'
  | 'TERVERIFIKASI'
  | 'DIREKOMENDASIKAN_SURVEI'
  | 'SURVEI_SELESAI'
  | 'LAYAK'
  | 'TIDAK_LAYAK';

export type InitialRecommendation =
  | 'PRIORITAS_TINGGI'
  | 'DIPERTIMBANGKAN'
  | 'TIDAK_MEMENUHI';

export type HousingCondition =
  | 'TIDAK_LAYAK_SEWA'
  | 'SEMI_PERMANEN'
  | 'SEDERHANA_LAYAK'
  | 'MILIK_SENDIRI_BAIK';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  nisn: string | null;
}

export interface ScoreCriterion {
  rawScore: number;
  weighted: number;
  maxWeight: number;
  label: string;
}

export interface ScoreBreakdown {
  income: ScoreCriterion;
  sktm: ScoreCriterion;
  dependents: ScoreCriterion;
  housing: ScoreCriterion;
  academic: ScoreCriterion;
}

export interface ApplicationItem {
  id: number;
  registration_code: string;
  student_user_id: number | null;
  nisn: string;
  student_name: string;
  class_name: string;
  academic_year: string;
  phone?: string;
  address?: string;
  parent_name: string;
  parent_job?: string;
  monthly_income: number;
  dependents_count: number;
  has_sktm: boolean;
  sktm_number: string | null;
  has_kip_dtks: boolean;
  housing_condition: HousingCondition;
  electricity_va: number;
  average_grade: number;
  attendance_pct: number;
  reason?: string;
  status: ApplicationStatus;
  source: 'PORTAL_SISWA' | 'INPUT_OPERATOR' | 'IMPORT_CSV';
  initial_score: number;
  score_breakdown: ScoreBreakdown;
  initial_recommendation: InitialRecommendation;
  operator_notes?: string | null;
  assessor_notes?: string | null;
  survey_date?: string | null;
  surveyor_name?: string | null;
  survey_house_match?: 'SESUAI' | 'SEBAGIAN_SESUAI' | 'TIDAK_SESUAI' | null;
  survey_score?: number | null;
  survey_notes?: string | null;
  final_score?: number | null;
  final_decision_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationDocument {
  id: number;
  application_id: number;
  doc_type: string;
  file_name: string;
  file_path: string;
  mime_type: string;
  file_size: number;
  is_valid: boolean | null;
  verification_note: string | null;
  uploaded_at: string;
}

export interface AuditLog {
  id: number;
  application_id: number;
  actor_name: string;
  actor_role: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  notes: string | null;
  created_at: string;
}

export interface ScoringWeights {
  weight_income: number;
  weight_sktm: number;
  weight_dependents: number;
  weight_housing: number;
  weight_academic: number;
  survey_threshold: number;
}

export interface StatsResponse {
  summary: {
    total: number;
    avg_initial_score: number;
    sktm_count: number;
    kip_count: number;
  };
  statusCounts: Record<string, number>;
  recommendationCounts: Record<string, number>;
  topClasses: { class_name: string; count: number; avg_score: number }[];
}
