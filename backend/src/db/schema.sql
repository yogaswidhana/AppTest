CREATE DATABASE IF NOT EXISTS sipb_sekolah
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sipb_sekolah;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role ENUM('SISWA', 'OPERATOR', 'ASESOR', 'KEPALA_SEKOLAH') NOT NULL,
  nisn VARCHAR(20) NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scoring_weights (
  id INT PRIMARY KEY,
  weight_income INT NOT NULL DEFAULT 35,
  weight_sktm INT NOT NULL DEFAULT 25,
  weight_dependents INT NOT NULL DEFAULT 15,
  weight_housing INT NOT NULL DEFAULT 15,
  weight_academic INT NOT NULL DEFAULT 10,
  survey_threshold INT NOT NULL DEFAULT 65,
  updated_by INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_weights_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  registration_code VARCHAR(30) NOT NULL UNIQUE,
  student_user_id INT NULL,
  nisn VARCHAR(20) NOT NULL,
  student_name VARCHAR(120) NOT NULL,
  class_name VARCHAR(30) NOT NULL,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026/2027',
  phone VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  parent_name VARCHAR(120) NOT NULL,
  parent_job VARCHAR(100) NOT NULL,
  monthly_income INT NOT NULL,
  dependents_count INT NOT NULL,
  has_sktm TINYINT(1) NOT NULL DEFAULT 0,
  sktm_number VARCHAR(80) NULL,
  has_kip_dtks TINYINT(1) NOT NULL DEFAULT 0,
  housing_condition ENUM('TIDAK_LAYAK_SEWA', 'SEMI_PERMANEN', 'SEDERHANA_LAYAK', 'MILIK_SENDIRI_BAIK') NOT NULL,
  electricity_va INT NOT NULL DEFAULT 900,
  average_grade DECIMAL(5,2) NOT NULL DEFAULT 80.00,
  attendance_pct DECIMAL(5,2) NOT NULL DEFAULT 95.00,
  reason TEXT NOT NULL,
  status ENUM(
    'MENUNGGU_VERIFIKASI',
    'PERLU_PERBAIKAN',
    'TERVERIFIKASI',
    'DIREKOMENDASIKAN_SURVEI',
    'SURVEI_SELESAI',
    'LAYAK',
    'TIDAK_LAYAK'
  ) NOT NULL DEFAULT 'MENUNGGU_VERIFIKASI',
  source ENUM('PORTAL_SISWA', 'INPUT_OPERATOR', 'IMPORT_CSV') NOT NULL DEFAULT 'PORTAL_SISWA',
  initial_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  score_breakdown TEXT NOT NULL,
  initial_recommendation ENUM('PRIORITAS_TINGGI', 'DIPERTIMBANGKAN', 'TIDAK_MEMENUHI') NOT NULL,
  operator_notes TEXT NULL,
  verified_by INT NULL,
  verified_at DATETIME NULL,
  assessor_notes TEXT NULL,
  assessed_by INT NULL,
  assessed_at DATETIME NULL,
  survey_date DATE NULL,
  surveyor_name VARCHAR(120) NULL,
  survey_house_match ENUM('SESUAI', 'SEBAGIAN_SESUAI', 'TIDAK_SESUAI') NULL,
  survey_score DECIMAL(5,2) NULL,
  survey_notes TEXT NULL,
  final_score DECIMAL(5,2) NULL,
  final_decision_notes TEXT NULL,
  decided_by INT NULL,
  decided_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_nisn_year (nisn, academic_year),
  INDEX idx_status_score (status, initial_score),
  INDEX idx_class (class_name),
  INDEX idx_student_name (student_name),
  INDEX idx_recommendation (initial_recommendation),
  CONSTRAINT fk_app_student_user FOREIGN KEY (student_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_app_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_app_assessed_by FOREIGN KEY (assessed_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_app_decided_by FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS application_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  doc_type ENUM('SKTM', 'KARTU_KELUARGA', 'SLIP_PENGHASILAN', 'FOTO_RUMAH', 'LAINNYA') NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INT NOT NULL,
  is_valid TINYINT(1) NULL,
  verification_note VARCHAR(255) NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_doc_app (application_id),
  CONSTRAINT fk_doc_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  actor_id INT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(30) NOT NULL,
  action VARCHAR(60) NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_app (application_id),
  CONSTRAINT fk_audit_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO scoring_weights (id, weight_income, weight_sktm, weight_dependents, weight_housing, weight_academic, survey_threshold)
VALUES (1, 35, 25, 15, 15, 10, 65)
ON DUPLICATE KEY UPDATE id = id;
