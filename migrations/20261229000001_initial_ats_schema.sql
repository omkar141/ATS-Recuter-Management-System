-- AWS Amplify Gen 3 / PostgreSQL 17 initial ATS schema
-- Translated 1:1 from backend/db/schema.sql (MySQL).
-- All 32 ATS business tables, foreign keys, unique constraints, and indexes are preserved.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared trigger function replicating MySQL ON UPDATE CURRENT_TIMESTAMP(3)
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP(3);
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS ats_records (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  module VARCHAR(64) NOT NULL,
  name VARCHAR(200) NOT NULL,
  detail TEXT NOT NULL,
  email VARCHAR(254) NULL,
  status VARCHAR(100) NOT NULL DEFAULT 'New',
  owner VARCHAR(100) NOT NULL,
  created_by VARCHAR(36) NOT NULL,
  custom_fields JSONB NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS idx_ats_records_module_updated ON ats_records (module, updated_at);
CREATE INDEX IF NOT EXISTS idx_ats_records_created_by ON ats_records (created_by);
DROP TRIGGER IF EXISTS trg_ats_records_updated_at ON ats_records;
CREATE TRIGGER trg_ats_records_updated_at BEFORE UPDATE ON ats_records
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_form_configs (
  module VARCHAR(64) NOT NULL PRIMARY KEY,
  config JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
DROP TRIGGER IF EXISTS trg_ats_form_configs_updated_at ON ats_form_configs;
CREATE TRIGGER trg_ats_form_configs_updated_at BEFORE UPDATE ON ats_form_configs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_smtp_config (
  config_id VARCHAR(32) NOT NULL PRIMARY KEY,
  host VARCHAR(255) NOT NULL,
  port INTEGER NOT NULL CHECK (port >= 0 AND port <= 65535),
  secure BOOLEAN NOT NULL DEFAULT FALSE,
  username VARCHAR(255) NOT NULL,
  password_encrypted JSONB NOT NULL,
  from_email VARCHAR(254) NOT NULL,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
DROP TRIGGER IF EXISTS trg_ats_smtp_config_updated_at ON ats_smtp_config;
CREATE TRIGGER trg_ats_smtp_config_updated_at BEFORE UPDATE ON ats_smtp_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_record_activity (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  record_id VARCHAR(36) NOT NULL,
  module VARCHAR(64) NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated')),
  actor_id VARCHAR(255) NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  changes JSONB NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS idx_ats_record_activity_record_created ON ats_record_activity (record_id, created_at);

CREATE TABLE IF NOT EXISTS ats_companies (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('client', 'vendor')),
  dba VARCHAR(200) NULL,
  type VARCHAR(100) NULL,
  industry VARCHAR(150) NULL,
  website VARCHAR(2048) NULL,
  tax_id VARCHAR(255) NULL,
  parent_id VARCHAR(36) NULL,
  owner_id VARCHAR(255) NOT NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  zip VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  payment_terms VARCHAR(32) NULL,
  billing_email VARCHAR(254) NULL,
  vms_name VARCHAR(150) NULL,
  vms_fee_pct NUMERIC(5,2) NULL,
  allowed_types JSONB NULL,
  visa_restrictions JSONB NULL,
  bg_check BOOLEAN NULL,
  drug_test BOOLEAN NULL,
  interview_process TEXT NULL,
  submission_format TEXT NULL,
  submission_limit INTEGER NULL CHECK (submission_limit IS NULL OR submission_limit >= 0),
  conversion_terms TEXT NULL,
  vendor_type VARCHAR(100) NULL,
  w9_file JSONB NULL,
  coi_file JSONB NULL,
  coi_expiry DATE NULL,
  tier SMALLINT NULL CHECK (tier IS NULL OR tier >= 0),
  skills JSONB NULL,
  hotlist_opt_in BOOLEAN NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_companies_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_companies_type ON ats_companies (entity_type);
CREATE INDEX IF NOT EXISTS idx_ats_companies_parent ON ats_companies (parent_id);
CREATE INDEX IF NOT EXISTS idx_ats_companies_owner ON ats_companies (owner_id);
DROP TRIGGER IF EXISTS trg_ats_companies_updated_at ON ats_companies;
CREATE TRIGGER trg_ats_companies_updated_at BEFORE UPDATE ON ats_companies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_company_locations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  zip VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_company_locations_company FOREIGN KEY (company_id) REFERENCES ats_companies (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_company_locations_company ON ats_company_locations (company_id, position);

CREATE TABLE IF NOT EXISTS ats_company_contacts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  name VARCHAR(100) NULL,
  title VARCHAR(100) NULL,
  role VARCHAR(100) NULL,
  email VARCHAR(254) NULL,
  phone VARCHAR(32) NULL,
  extension VARCHAR(10) NULL,
  linkedin_url VARCHAR(2048) NULL,
  primary_contact BOOLEAN NOT NULL DEFAULT FALSE,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_company_contacts_company FOREIGN KEY (company_id) REFERENCES ats_companies (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_company_contacts_company ON ats_company_contacts (company_id, position);

CREATE TABLE IF NOT EXISTS ats_company_contracts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  company_id VARCHAR(36) NOT NULL,
  type VARCHAR(100) NULL,
  signed_date DATE NULL,
  expiry DATE NULL,
  file JSONB NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_company_contracts_company FOREIGN KEY (company_id) REFERENCES ats_companies (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_company_contracts_company ON ats_company_contracts (company_id, position);

CREATE TABLE IF NOT EXISTS ats_candidates (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  first_name VARCHAR(100) NULL,
  middle_name VARCHAR(100) NULL,
  last_name VARCHAR(100) NULL,
  alt_email VARCHAR(254) NULL,
  phone VARCHAR(32) NULL,
  alt_phone VARCHAR(32) NULL,
  linkedin_url VARCHAR(2048) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  zip VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  relocation VARCHAR(32) NULL,
  preferred_locations JSONB NULL,
  work_mode_pref VARCHAR(32) NULL,
  work_auth VARCHAR(50) NULL,
  visa_expiry DATE NULL,
  visa_sponsor VARCHAR(255) NULL,
  current_title VARCHAR(200) NULL,
  current_employer VARCHAR(200) NULL,
  total_exp NUMERIC(4,1) NULL,
  us_exp NUMERIC(4,1) NULL,
  relevant_exp NUMERIC(4,1) NULL,
  primary_skills JSONB NULL,
  secondary_skills JSONB NULL,
  summary TEXT NULL,
  certifications JSONB NULL,
  engagement_prefs JSONB NULL,
  rate_w2 NUMERIC(10,2) NULL,
  rate_c2c NUMERIC(10,2) NULL,
  salary_fte NUMERIC(12,2) NULL,
  current_rate NUMERIC(10,2) NULL,
  availability VARCHAR(32) NULL,
  available_on DATE NULL,
  notice_days INTEGER NULL CHECK (notice_days IS NULL OR notice_days >= 0),
  vendor_id VARCHAR(36) NULL,
  vendor_contact_id VARCHAR(36) NULL,
  source VARCHAR(100) NULL,
  referred_by VARCHAR(255) NULL,
  consent_given BOOLEAN NULL,
  do_not_contact BOOLEAN NOT NULL DEFAULT FALSE,
  consent_date TIMESTAMPTZ(3) NULL,
  owner_id VARCHAR(255) NOT NULL,
  tags JSONB NULL,
  notes TEXT NULL,
  resume_file JSONB NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_candidates_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_candidates_name ON ats_candidates (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_ats_candidates_email ON ats_candidates (alt_email);
CREATE INDEX IF NOT EXISTS idx_ats_candidates_owner ON ats_candidates (owner_id);
CREATE INDEX IF NOT EXISTS idx_ats_candidates_vendor ON ats_candidates (vendor_id);
DROP TRIGGER IF EXISTS trg_ats_candidates_updated_at ON ats_candidates;
CREATE TRIGGER trg_ats_candidates_updated_at BEFORE UPDATE ON ats_candidates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_candidate_education (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NULL,
  degree VARCHAR(150) NULL,
  major VARCHAR(150) NULL,
  university VARCHAR(200) NULL,
  country VARCHAR(100) NULL,
  year SMALLINT NULL CHECK (year IS NULL OR year >= 0),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_candidate_education_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_candidate_education ON ats_candidate_education (candidate_id, position);

CREATE TABLE IF NOT EXISTS ats_candidate_work_history (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NOT NULL,
  employer VARCHAR(200) NULL,
  client VARCHAR(200) NULL,
  title VARCHAR(200) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  description TEXT NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_candidate_work_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_candidate_work_history ON ats_candidate_work_history (candidate_id, position);

CREATE TABLE IF NOT EXISTS ats_candidate_references (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NOT NULL,
  name VARCHAR(150) NULL,
  company VARCHAR(200) NULL,
  relation VARCHAR(100) NULL,
  email VARCHAR(254) NULL,
  phone VARCHAR(32) NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_candidate_references_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_candidate_references ON ats_candidate_references (candidate_id, position);

CREATE TABLE IF NOT EXISTS ats_candidate_documents (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NOT NULL,
  type VARCHAR(100) NULL,
  file JSONB NULL,
  expiry DATE NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_candidate_documents_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_candidate_documents ON ats_candidate_documents (candidate_id, position);

CREATE TABLE IF NOT EXISTS ats_requirements (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  client_id VARCHAR(36) NULL,
  end_client_id VARCHAR(36) NULL,
  vendor_id VARCHAR(36) NULL,
  contact_id VARCHAR(36) NULL,
  client_ref VARCHAR(100) NULL,
  source VARCHAR(32) NULL,
  received_on DATE NULL,
  title VARCHAR(200) NULL,
  domain VARCHAR(150) NULL,
  jd_html TEXT NULL,
  jd_file JSONB NULL,
  must_skills JSONB NULL,
  nice_skills JSONB NULL,
  min_exp NUMERIC(4,1) NULL,
  max_exp NUMERIC(4,1) NULL,
  education VARCHAR(200) NULL,
  certifications JSONB NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  work_mode VARCHAR(32) NULL,
  local_only BOOLEAN NOT NULL DEFAULT FALSE,
  engagement_types JSONB NULL,
  duration_months SMALLINT NULL CHECK (duration_months IS NULL OR duration_months >= 0),
  extension_possible BOOLEAN NULL,
  start_date DATE NULL,
  openings SMALLINT NOT NULL DEFAULT 1 CHECK (openings >= 0),
  priority VARCHAR(16) NOT NULL DEFAULT 'Medium',
  deadline_at TIMESTAMPTZ(3) NULL,
  max_submissions SMALLINT NULL CHECK (max_submissions IS NULL OR max_submissions >= 0),
  bill_rate_min NUMERIC(10,2) NULL,
  bill_rate_max NUMERIC(10,2) NULL,
  pay_rate_cap NUMERIC(10,2) NULL,
  salary_min NUMERIC(12,2) NULL,
  salary_max NUMERIC(12,2) NULL,
  ot_rate NUMERIC(10,2) NULL,
  visa_allowed JSONB NULL,
  clearance VARCHAR(100) NULL,
  interview_rounds SMALLINT NULL CHECK (interview_rounds IS NULL OR interview_rounds >= 0),
  interview_mode VARCHAR(32) NULL,
  bg_check BOOLEAN NULL,
  drug_test BOOLEAN NULL,
  owner_id VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Draft',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_requirements_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_requirements_client FOREIGN KEY (client_id) REFERENCES ats_companies (record_id),
  CONSTRAINT fk_ats_requirements_end_client FOREIGN KEY (end_client_id) REFERENCES ats_companies (record_id),
  CONSTRAINT fk_ats_requirements_vendor FOREIGN KEY (vendor_id) REFERENCES ats_companies (record_id),
  CONSTRAINT fk_ats_requirements_contact FOREIGN KEY (contact_id) REFERENCES ats_company_contacts (id)
);
CREATE INDEX IF NOT EXISTS idx_ats_requirements_client_status ON ats_requirements (client_id, status);
CREATE INDEX IF NOT EXISTS idx_ats_requirements_owner ON ats_requirements (owner_id);
CREATE INDEX IF NOT EXISTS idx_ats_requirements_deadline ON ats_requirements (deadline_at);
DROP TRIGGER IF EXISTS trg_ats_requirements_updated_at ON ats_requirements;
CREATE TRIGGER trg_ats_requirements_updated_at BEFORE UPDATE ON ats_requirements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_requirement_recruiters (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  requirement_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  role VARCHAR(80) NOT NULL,
  credit_pct NUMERIC(5,2) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_requirement_recruiters_requirement FOREIGN KEY (requirement_id) REFERENCES ats_requirements (record_id) ON DELETE CASCADE,
  CONSTRAINT uq_ats_requirement_recruiter UNIQUE (requirement_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_requirement_recruiters_user ON ats_requirement_recruiters (user_id);

CREATE TABLE IF NOT EXISTS ats_master_data (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  list_key VARCHAR(80) NOT NULL,
  value VARCHAR(255) NOT NULL,
  label VARCHAR(255) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT uq_ats_master_data_value UNIQUE (list_key, value)
);
CREATE INDEX IF NOT EXISTS idx_ats_master_data_active ON ats_master_data (list_key, is_active, position);
DROP TRIGGER IF EXISTS trg_ats_master_data_updated_at ON ats_master_data;
CREATE TRIGGER trg_ats_master_data_updated_at BEFORE UPDATE ON ats_master_data
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_uploads (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  stored_name VARCHAR(80) NOT NULL UNIQUE,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  uploaded_by VARCHAR(36) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS idx_ats_uploads_uploaded_by ON ats_uploads (uploaded_by);

CREATE TABLE IF NOT EXISTS ats_submissions (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NULL,
  requirement_id VARCHAR(36) NULL,
  work_auth VARCHAR(50) NULL,
  location VARCHAR(200) NULL,
  relocation VARCHAR(32) NULL,
  total_exp NUMERIC(4,1) NULL,
  availability VARCHAR(100) NULL,
  interview_slots JSONB NULL,
  engagement_type VARCHAR(16) NULL,
  bill_rate NUMERIC(10,2) NULL,
  pay_rate NUMERIC(10,2) NULL,
  burden NUMERIC(10,2) NULL,
  vendor_fee NUMERIC(10,2) NULL,
  margin NUMERIC(10,2) NULL,
  resume_file JSONB NULL,
  skill_matrix JSONB NULL,
  cover_note TEXT NULL,
  attachments JSONB NULL,
  rtr_status VARCHAR(16) NOT NULL DEFAULT 'Pending',
  rtr_at TIMESTAMPTZ(3) NULL,
  rtr_file JSONB NULL,
  consent_given BOOLEAN NULL,
  tech_rating SMALLINT NULL CHECK (tech_rating IS NULL OR tech_rating >= 0),
  comm_rating SMALLINT NULL CHECK (comm_rating IS NULL OR comm_rating >= 0),
  screening_notes TEXT NULL,
  client_contact_id VARCHAR(36) NULL,
  submit_mode VARCHAR(32) NULL,
  submitted_at TIMESTAMPTZ(3) NULL,
  stage VARCHAR(32) NOT NULL DEFAULT 'Draft',
  approved_by VARCHAR(255) NULL,
  reason_code VARCHAR(100) NULL,
  next_follow_up TIMESTAMPTZ(3) NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_submissions_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_submissions_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id),
  CONSTRAINT fk_ats_submissions_requirement FOREIGN KEY (requirement_id) REFERENCES ats_requirements (record_id),
  CONSTRAINT fk_ats_submissions_contact FOREIGN KEY (client_contact_id) REFERENCES ats_company_contacts (id)
);
CREATE INDEX IF NOT EXISTS idx_ats_submissions_candidate ON ats_submissions (candidate_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ats_submissions_requirement ON ats_submissions (requirement_id, stage);
CREATE INDEX IF NOT EXISTS idx_ats_submissions_follow_up ON ats_submissions (next_follow_up);
DROP TRIGGER IF EXISTS trg_ats_submissions_updated_at ON ats_submissions;
CREATE TRIGGER trg_ats_submissions_updated_at BEFORE UPDATE ON ats_submissions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_interviews (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  submission_id VARCHAR(36) NULL,
  round_no SMALLINT NULL CHECK (round_no IS NULL OR round_no >= 0),
  type VARCHAR(32) NULL,
  interview_date DATE NULL,
  start_time TIME NULL,
  time_zone VARCHAR(64) NULL,
  duration_min SMALLINT NULL CHECK (duration_min IS NULL OR duration_min >= 0),
  mode VARCHAR(16) NULL,
  meeting_url VARCHAR(2048) NULL,
  location VARCHAR(255) NULL,
  dial_in VARCHAR(500) NULL,
  coordinator_id VARCHAR(255) NULL,
  prep_notes TEXT NULL,
  send_invite BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(16) NOT NULL DEFAULT 'Scheduled',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_interviews_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_interviews_submission FOREIGN KEY (submission_id) REFERENCES ats_submissions (record_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_interviews_submission_date ON ats_interviews (submission_id, interview_date);
DROP TRIGGER IF EXISTS trg_ats_interviews_updated_at ON ats_interviews;
CREATE TRIGGER trg_ats_interviews_updated_at BEFORE UPDATE ON ats_interviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_interview_panel (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  interview_id VARCHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NULL,
  title VARCHAR(100) NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_interview_panel_interview FOREIGN KEY (interview_id) REFERENCES ats_interviews (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_interview_panel_order ON ats_interview_panel (interview_id, position);

CREATE TABLE IF NOT EXISTS ats_interview_feedback (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  interview_id VARCHAR(36) NOT NULL,
  tech_score SMALLINT NULL CHECK (tech_score IS NULL OR tech_score >= 0),
  comm_score SMALLINT NULL CHECK (comm_score IS NULL OR comm_score >= 0),
  fit_score SMALLINT NULL CHECK (fit_score IS NULL OR fit_score >= 0),
  comments TEXT NULL,
  result VARCHAR(16) NULL,
  next_step VARCHAR(2000) NULL,
  CONSTRAINT fk_ats_interview_feedback_interview FOREIGN KEY (interview_id) REFERENCES ats_interviews (record_id) ON DELETE CASCADE,
  CONSTRAINT uq_ats_interview_feedback_interview UNIQUE (interview_id)
);

CREATE TABLE IF NOT EXISTS ats_offers (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  submission_id VARCHAR(36) NULL,
  offer_date DATE NULL,
  engagement_type VARCHAR(16) NULL,
  pay_rate NUMERIC(12,2) NULL,
  salary NUMERIC(12,2) NULL,
  rate_unit VARCHAR(16) NULL,
  bill_rate NUMERIC(12,2) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  duration_months SMALLINT NULL CHECK (duration_months IS NULL OR duration_months >= 0),
  work_location VARCHAR(255) NULL,
  work_mode VARCHAR(16) NULL,
  benefits TEXT NULL,
  per_diem NUMERIC(12,2) NULL,
  joining_bonus NUMERIC(12,2) NULL,
  conversion_fee NUMERIC(12,2) NULL,
  placement_fee_pct NUMERIC(5,2) NULL,
  guarantee_days INTEGER NULL CHECK (guarantee_days IS NULL OR guarantee_days >= 0),
  offer_file JSONB NULL,
  signed_file JSONB NULL,
  valid_until DATE NULL,
  status VARCHAR(16) NOT NULL,
  decline_reason VARCHAR(2000) NULL,
  notes TEXT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_offers_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_offers_submission FOREIGN KEY (submission_id) REFERENCES ats_submissions (record_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_offers_submission_status ON ats_offers (submission_id, status);
DROP TRIGGER IF EXISTS trg_ats_offers_updated_at ON ats_offers;
CREATE TRIGGER trg_ats_offers_updated_at BEFORE UPDATE ON ats_offers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_offer_onboarding_items (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  offer_id VARCHAR(36) NOT NULL,
  item VARCHAR(200) NOT NULL,
  owner VARCHAR(255) NULL,
  due_date DATE NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Pending',
  file JSONB NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_offer_onboarding_offer FOREIGN KEY (offer_id) REFERENCES ats_offers (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_offer_onboarding_order ON ats_offer_onboarding_items (offer_id, position);

CREATE TABLE IF NOT EXISTS ats_placements (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  offer_id VARCHAR(36) NOT NULL,
  submission_id VARCHAR(36) NOT NULL,
  candidate_id VARCHAR(36) NOT NULL,
  requirement_id VARCHAR(36) NULL,
  client_id VARCHAR(36) NULL,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  engagement_type VARCHAR(16) NOT NULL,
  pay_rate NUMERIC(12,2) NULL,
  salary NUMERIC(12,2) NULL,
  bill_rate NUMERIC(12,2) NOT NULL,
  work_location VARCHAR(255) NULL,
  work_mode VARCHAR(16) NULL,
  placement_fee_pct NUMERIC(5,2) NULL,
  guarantee_days INTEGER NULL CHECK (guarantee_days IS NULL OR guarantee_days >= 0),
  status VARCHAR(32) NOT NULL DEFAULT 'Active',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_placements_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_placements_offer FOREIGN KEY (offer_id) REFERENCES ats_offers (record_id),
  CONSTRAINT fk_ats_placements_submission FOREIGN KEY (submission_id) REFERENCES ats_submissions (record_id),
  CONSTRAINT fk_ats_placements_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id),
  CONSTRAINT fk_ats_placements_requirement FOREIGN KEY (requirement_id) REFERENCES ats_requirements (record_id),
  CONSTRAINT fk_ats_placements_client FOREIGN KEY (client_id) REFERENCES ats_companies (record_id),
  CONSTRAINT uq_ats_placements_offer UNIQUE (offer_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_placements_candidate ON ats_placements (candidate_id, status);
CREATE INDEX IF NOT EXISTS idx_ats_placements_client ON ats_placements (client_id, status);
CREATE INDEX IF NOT EXISTS idx_ats_placements_dates ON ats_placements (start_date, end_date);
DROP TRIGGER IF EXISTS trg_ats_placements_updated_at ON ats_placements;
CREATE TRIGGER trg_ats_placements_updated_at BEFORE UPDATE ON ats_placements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_bench_profiles (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NULL,
  bench_start_date DATE NOT NULL,
  skills TEXT NULL,
  work_auth VARCHAR(50) NULL,
  location VARCHAR(200) NULL,
  availability VARCHAR(100) NULL,
  marketer_id VARCHAR(255) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Available',
  notes TEXT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_bench_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_bench_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_bench_status_date ON ats_bench_profiles (status, bench_start_date);
CREATE INDEX IF NOT EXISTS idx_ats_bench_marketer ON ats_bench_profiles (marketer_id, status);
DROP TRIGGER IF EXISTS trg_ats_bench_profiles_updated_at ON ats_bench_profiles;
CREATE TRIGGER trg_ats_bench_profiles_updated_at BEFORE UPDATE ON ats_bench_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_hotlists (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  criteria TEXT NULL,
  candidate_ids JSONB NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Draft',
  scheduled_at TIMESTAMPTZ(3) NULL,
  consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_hotlists_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_hotlists_status_schedule ON ats_hotlists (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_ats_hotlists_candidates_gin ON ats_hotlists USING GIN (candidate_ids);
DROP TRIGGER IF EXISTS trg_ats_hotlists_updated_at ON ats_hotlists;
CREATE TRIGGER trg_ats_hotlists_updated_at BEFORE UPDATE ON ats_hotlists
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_h1b_cases (
  record_id VARCHAR(36) NOT NULL PRIMARY KEY,
  candidate_id VARCHAR(36) NULL,
  owner_id VARCHAR(255) NOT NULL,
  source VARCHAR(100) NULL,
  lead_date DATE NULL,
  legal_name VARCHAR(200) NULL,
  encrypted_personal JSONB NOT NULL,
  masked_personal JSONB NOT NULL,
  birth_country VARCHAR(100) NULL,
  citizenship_country VARCHAR(100) NULL,
  passport_expiry DATE NULL,
  visa_type VARCHAR(100) NULL,
  current_employer VARCHAR(200) NULL,
  employer_city VARCHAR(100) NULL,
  job_title VARCHAR(200) NULL,
  current_wage NUMERIC(12,2) NULL,
  receipt_no_current VARCHAR(100) NULL,
  i797_from DATE NULL,
  i797_to DATE NULL,
  i94_no VARCHAR(100) NULL,
  i94_expiry DATE NULL,
  h1b_first_start DATE NULL,
  max_out_date DATE NULL,
  last_pay_date DATE NULL,
  in_us BOOLEAN NULL,
  dependents_count SMALLINT NULL CHECK (dependents_count IS NULL OR dependents_count >= 0),
  offer_title VARCHAR(200) NULL,
  offer_wage NUMERIC(12,2) NULL,
  proposed_start DATE NULL,
  worksite_address VARCHAR(255) NULL,
  client_id VARCHAR(36) NULL,
  requirement_id VARCHAR(36) NULL,
  lca_number VARCHAR(100) NULL,
  soc_code VARCHAR(32) NULL,
  wage_level VARCHAR(32) NULL,
  prevailing_wage NUMERIC(12,2) NULL,
  lca_filed_on DATE NULL,
  lca_certified_on DATE NULL,
  lca_status VARCHAR(16) NULL,
  attorney_id VARCHAR(255) NULL,
  petition_type VARCHAR(100) NULL,
  premium BOOLEAN NULL,
  filed_on DATE NULL,
  receipt_no VARCHAR(100) NULL,
  decision VARCHAR(32) NULL,
  decided_on DATE NULL,
  approval_from DATE NULL,
  approval_to DATE NULL,
  rfe_received_on DATE NULL,
  rfe_due_on DATE NULL,
  rfe_responded_on DATE NULL,
  rfe_notes TEXT NULL,
  counsel_confirmed BOOLEAN NULL,
  counsel_note TEXT NULL,
  joined_on DATE NULL,
  stage VARCHAR(32) NOT NULL DEFAULT 'Draft',
  next_action VARCHAR(200) NULL,
  next_action_due DATE NULL,
  drop_reason TEXT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 0),
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_h1b_record FOREIGN KEY (record_id) REFERENCES ats_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_ats_h1b_candidate FOREIGN KEY (candidate_id) REFERENCES ats_candidates (record_id),
  CONSTRAINT fk_ats_h1b_client FOREIGN KEY (client_id) REFERENCES ats_companies (record_id),
  CONSTRAINT fk_ats_h1b_requirement FOREIGN KEY (requirement_id) REFERENCES ats_requirements (record_id)
);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_owner_stage ON ats_h1b_cases (owner_id, stage);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_next_action ON ats_h1b_cases (next_action_due);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_receipt ON ats_h1b_cases (receipt_no_current);
DROP TRIGGER IF EXISTS trg_ats_h1b_cases_updated_at ON ats_h1b_cases;
CREATE TRIGGER trg_ats_h1b_cases_updated_at BEFORE UPDATE ON ats_h1b_cases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_h1b_documents (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  case_id VARCHAR(36) NOT NULL,
  type VARCHAR(100) NOT NULL,
  file JSONB NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'Needed',
  expiry DATE NULL,
  verified_by VARCHAR(255) NULL,
  remarks VARCHAR(1000) NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_h1b_documents_case FOREIGN KEY (case_id) REFERENCES ats_h1b_cases (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_documents_case ON ats_h1b_documents (case_id, position);

CREATE TABLE IF NOT EXISTS ats_h1b_costs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  case_id VARCHAR(36) NOT NULL,
  type VARCHAR(16) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  paid_by VARCHAR(100) NULL,
  paid_date DATE NULL,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT fk_ats_h1b_costs_case FOREIGN KEY (case_id) REFERENCES ats_h1b_cases (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_costs_case ON ats_h1b_costs (case_id, position);

CREATE TABLE IF NOT EXISTS ats_h1b_reveal_log (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  case_id VARCHAR(36) NOT NULL,
  actor_id VARCHAR(255) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  fields JSONB NOT NULL,
  revealed_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_h1b_reveal_case FOREIGN KEY (case_id) REFERENCES ats_h1b_cases (record_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ats_h1b_reveal_case_time ON ats_h1b_reveal_log (case_id, revealed_at);

CREATE TABLE IF NOT EXISTS ats_access_roles (
  role_key VARCHAR(48) NOT NULL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  permissions JSONB NOT NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);
DROP TRIGGER IF EXISTS trg_ats_access_roles_updated_at ON ats_access_roles;
CREATE TRIGGER trg_ats_access_roles_updated_at BEFORE UPDATE ON ats_access_roles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS ats_user_access_roles (
  user_id VARCHAR(36) NOT NULL PRIMARY KEY,
  role_key VARCHAR(48) NOT NULL,
  assigned_by VARCHAR(255) NOT NULL,
  assigned_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ats_user_access_role FOREIGN KEY (role_key) REFERENCES ats_access_roles (role_key)
    ON UPDATE CASCADE ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_ats_user_access_roles_role ON ats_user_access_roles (role_key);

-- Track applied SQL migrations when run via backend/scripts/migrate.js
CREATE TABLE IF NOT EXISTS ats_schema_migrations (
  filename VARCHAR(255) NOT NULL PRIMARY KEY,
  applied_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

