CREATE TABLE IF NOT EXISTS ats_records (
  id CHAR(36) NOT NULL PRIMARY KEY,
  module VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  detail TEXT NOT NULL,
  email VARCHAR(254) NULL,
  status VARCHAR(100) NOT NULL DEFAULT 'New',
  owner VARCHAR(100) NOT NULL,
  created_by VARCHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  INDEX idx_ats_records_module_updated (module, updated_at),
  INDEX idx_ats_records_created_by (created_by)
);

CREATE TABLE IF NOT EXISTS ats_uploads (
  id CHAR(36) NOT NULL PRIMARY KEY,
  stored_name VARCHAR(80) NOT NULL UNIQUE,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size BIGINT UNSIGNED NOT NULL,
  uploaded_by VARCHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_ats_uploads_uploaded_by (uploaded_by)
);
