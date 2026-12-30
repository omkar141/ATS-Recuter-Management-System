-- WARNING: DESTRUCTIVE! This permanently deletes ALL data in the 33 public.ats_* tables.
-- Take and verify a backup first if the database contains real records.
--
-- Scope: Drops ONLY the application-owned public.ats_* tables and set_updated_at().
-- Does NOT touch AWS Amplify Gen 3 managed schemas (`amplify.migrations` or `auth.*`).
--
-- Run order in PostgreSQL SQL Editor:
--   1. backend/db/drop-old-ats-tables.sql            (this file)
--   2. migrations/20261229000001_initial_ats_schema.sql
--   3. migrations/20261229000002_seed_master_data_and_roles.sql

DROP TABLE IF EXISTS public.ats_user_access_roles CASCADE;
DROP TABLE IF EXISTS public.ats_access_roles CASCADE;
DROP TABLE IF EXISTS public.ats_h1b_reveal_log CASCADE;
DROP TABLE IF EXISTS public.ats_h1b_costs CASCADE;
DROP TABLE IF EXISTS public.ats_h1b_documents CASCADE;
DROP TABLE IF EXISTS public.ats_h1b_cases CASCADE;
DROP TABLE IF EXISTS public.ats_hotlists CASCADE;
DROP TABLE IF EXISTS public.ats_bench_profiles CASCADE;
DROP TABLE IF EXISTS public.ats_placements CASCADE;
DROP TABLE IF EXISTS public.ats_offer_onboarding_items CASCADE;
DROP TABLE IF EXISTS public.ats_offers CASCADE;
DROP TABLE IF EXISTS public.ats_interview_feedback CASCADE;
DROP TABLE IF EXISTS public.ats_interview_panel CASCADE;
DROP TABLE IF EXISTS public.ats_interviews CASCADE;
DROP TABLE IF EXISTS public.ats_submissions CASCADE;
DROP TABLE IF EXISTS public.ats_uploads CASCADE;
DROP TABLE IF EXISTS public.ats_master_data CASCADE;
DROP TABLE IF EXISTS public.ats_requirement_recruiters CASCADE;
DROP TABLE IF EXISTS public.ats_requirements CASCADE;
DROP TABLE IF EXISTS public.ats_candidate_documents CASCADE;
DROP TABLE IF EXISTS public.ats_candidate_references CASCADE;
DROP TABLE IF EXISTS public.ats_candidate_work_history CASCADE;
DROP TABLE IF EXISTS public.ats_candidate_education CASCADE;
DROP TABLE IF EXISTS public.ats_candidates CASCADE;
DROP TABLE IF EXISTS public.ats_company_contracts CASCADE;
DROP TABLE IF EXISTS public.ats_company_contacts CASCADE;
DROP TABLE IF EXISTS public.ats_company_locations CASCADE;
DROP TABLE IF EXISTS public.ats_companies CASCADE;
DROP TABLE IF EXISTS public.ats_record_activity CASCADE;
DROP TABLE IF EXISTS public.ats_smtp_config CASCADE;
DROP TABLE IF EXISTS public.ats_form_configs CASCADE;
DROP TABLE IF EXISTS public.ats_records CASCADE;
DROP TABLE IF EXISTS public.ats_schema_migrations CASCADE;

DROP FUNCTION IF EXISTS public.set_updated_at() CASCADE;

