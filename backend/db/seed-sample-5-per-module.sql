-- Sample seed data: 5 records in EVERY ATS module (PostgreSQL 17).
-- Idempotent (safe to re-run): uses fixed UUIDs and ON CONFLICT DO NOTHING.
-- Does NOT store real personal data or touch auth.* tables.
-- Uses the existing admin@staffflow.in user id from auth."user" when present; otherwise 'system'.

DO $$
DECLARE
  v_owner_id   TEXT := 'system';
  v_owner_name TEXT := 'Super Admin';
  v_i          INT;
  v_comp_id    TEXT;
  v_cand_id    TEXT;
  v_req_id     TEXT;
  v_sub_id     TEXT;
  v_int_id     TEXT;
  v_off_id     TEXT;
  v_plc_id     TEXT;
  v_bench_id   TEXT;
  v_hot_id     TEXT;
  v_h1b_id     TEXT;
  v_work_id    TEXT;
  v_all_cands  JSONB;
BEGIN
  IF to_regclass('auth."user"') IS NOT NULL THEN
    SELECT id, COALESCE(name, email, 'Super Admin')
      INTO v_owner_id, v_owner_name
    FROM auth."user"
    WHERE LOWER(email) = 'admin@staffflow.in'
    LIMIT 1;
  END IF;

  IF v_owner_id IS NULL THEN
    v_owner_id := 'system';
    v_owner_name := 'Super Admin';
  END IF;

  -- 1. Clients & Vendors (5)
  FOR v_i IN 1..5 LOOP
    v_comp_id := format('10000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, email, status, owner, created_by)
    VALUES (
      v_comp_id, 'Clients & Vendors',
      (ARRAY['Acme Cloud Corp', 'Northstar FinTech', 'Vertex Health Systems', 'BluePeak Retail', 'Summit Partners LLC'])[v_i],
      CASE WHEN v_i <= 3 THEN 'Direct client' ELSE 'Prime vendor' END,
      format('billing%s@example.com', v_i),
      'Active', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_companies (record_id, entity_type, type, industry, city, state, country, payment_terms, owner_id, updated_by)
    VALUES (
      v_comp_id,
      CASE WHEN v_i <= 3 THEN 'client' ELSE 'vendor' END,
      CASE WHEN v_i <= 3 THEN 'Direct client' ELSE 'Prime vendor' END,
      (ARRAY['Cloud Software', 'Financial Services', 'Healthcare', 'Retail', 'IT Staffing'])[v_i],
      (ARRAY['Austin', 'New York', 'Boston', 'Seattle', 'Dallas'])[v_i],
      (ARRAY['TX', 'NY', 'MA', 'WA', 'TX'])[v_i],
      'United States', 'Net 30', v_owner_id, v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;

    INSERT INTO ats_record_activity (id, record_id, module, action, actor_id, actor_name, changes)
    VALUES (
      format('90000001-0000-4000-8000-%s', lpad(v_i::text, 12, '0')),
      v_comp_id, 'Clients & Vendors', 'created', v_owner_id, v_owner_name,
      jsonb_build_object('status', jsonb_build_object('from', NULL, 'to', 'Active'))
    ) ON CONFLICT (id) DO NOTHING;
  END LOOP;

  -- 2. Candidates (5)
  FOR v_i IN 1..5 LOOP
    v_cand_id := format('20000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, email, status, owner, created_by)
    VALUES (
      v_cand_id, 'Candidates',
      (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i],
      (ARRAY['Senior React / TypeScript Engineer', 'AWS DevOps Engineer', 'Java Microservices Lead', 'Python Data Engineer', 'QA Automation Engineer'])[v_i],
      format('candidate%s@example.com', v_i),
      'Active', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_candidates (
      record_id, first_name, last_name, phone, city, state, country, work_auth,
      current_title, total_exp, primary_skills, availability, rate_c2c, owner_id, updated_by
    ) VALUES (
      v_cand_id,
      (ARRAY['Aarav', 'Maya', 'Daniel', 'Sophia', 'Liam'])[v_i],
      (ARRAY['Sharma', 'Patel', 'Kim', 'Rivera', 'Brooks'])[v_i],
      format('+1-555-010-%s', lpad(v_i::text, 4, '0')),
      (ARRAY['Austin', 'Atlanta', 'Chicago', 'San Jose', 'Denver'])[v_i],
      (ARRAY['TX', 'GA', 'IL', 'CA', 'CO'])[v_i],
      'United States',
      (ARRAY['US Citizen', 'Green Card', 'H-1B', 'H4 EAD', 'OPT'])[v_i],
      (ARRAY['Senior Frontend Engineer', 'DevOps Engineer', 'Staff Java Engineer', 'Data Engineer', 'SDET Lead'])[v_i],
      (ARRAY[8.5, 7.0, 10.0, 6.5, 5.5])[v_i],
      (ARRAY['["React","TypeScript","AWS"]','["AWS","DevOps","Python"]','["Java","SQL","AWS"]','["Python","SQL","Data Engineering"]','["QA Automation","JavaScript","SQL"]'])[v_i]::jsonb,
      'Immediate',
      (ARRAY[85, 95, 105, 90, 75])[v_i],
      v_owner_id, v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;

    INSERT INTO ats_record_activity (id, record_id, module, action, actor_id, actor_name, changes)
    VALUES (
      format('90000002-0000-4000-8000-%s', lpad(v_i::text, 12, '0')),
      v_cand_id, 'Candidates', 'created', v_owner_id, v_owner_name,
      jsonb_build_object('status', jsonb_build_object('from', NULL, 'to', 'Active'))
    ) ON CONFLICT (id) DO NOTHING;
  END LOOP;

  -- 3. Requirements (5)
  FOR v_i IN 1..5 LOOP
    v_req_id  := format('30000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_comp_id := format('10000000-0000-4000-8000-%s', lpad((1 + ((v_i - 1) % 3))::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_req_id, 'Requirements',
      (ARRAY['Senior React Developer', 'Cloud DevOps Architect', 'Java Spring Lead', 'Snowflake Data Engineer', 'Playwright QA Lead'])[v_i],
      format('REQ-%s · Remote · Full-time contract', 1000 + v_i),
      'Open', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_requirements (
      record_id, client_id, client_ref, title, work_mode, engagement_types,
      city, state, openings, priority, bill_rate_min, bill_rate_max,
      must_skills, owner_id, status, updated_by
    ) VALUES (
      v_req_id, v_comp_id, format('REQ-%s', 1000 + v_i),
      (ARRAY['Senior React Developer', 'Cloud DevOps Architect', 'Java Spring Lead', 'Snowflake Data Engineer', 'Playwright QA Lead'])[v_i],
      (ARRAY['Remote', 'Hybrid', 'Remote', 'Onsite', 'Remote'])[v_i],
      '["C2C","W2"]'::jsonb,
      (ARRAY['Austin', 'New York', 'Boston', 'Seattle', 'Dallas'])[v_i],
      (ARRAY['TX', 'NY', 'MA', 'WA', 'TX'])[v_i],
      2, (ARRAY['High', 'Urgent', 'Medium', 'High', 'Low'])[v_i],
      85, 120,
      (ARRAY['["React","TypeScript"]','["AWS","DevOps"]','["Java","SQL"]','["Python","SQL"]','["QA Automation"]'])[v_i]::jsonb,
      v_owner_id, 'Open', v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 4. Submissions (5)
  FOR v_i IN 1..5 LOOP
    v_sub_id  := format('40000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_cand_id := format('20000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_req_id  := format('30000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_sub_id, 'Submissions',
      format('Submission #%s · %s', v_i, (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'Submitted to client hiring manager',
      (ARRAY['Submitted', 'Shortlisted', 'Interviewing', 'Offer', 'Submitted'])[v_i],
      v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_submissions (
      record_id, candidate_id, requirement_id, engagement_type,
      bill_rate, pay_rate, margin, rtr_status, stage, submitted_at, updated_by
    ) VALUES (
      v_sub_id, v_cand_id, v_req_id, 'C2C',
      110, 85, 25, 'Approved',
      (ARRAY['Submitted', 'Shortlisted', 'Interviewing', 'Offer', 'Submitted'])[v_i],
      CURRENT_TIMESTAMP(3), v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 5. Interviews (5) under module "Interviews & Offers"
  FOR v_i IN 1..5 LOOP
    v_int_id := format('51000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_sub_id := format('40000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_int_id, 'Interviews & Offers',
      format('Interview Round %s · %s', 1 + (v_i % 2), (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'Technical video interview',
      'Scheduled', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_interviews (
      record_id, submission_id, round_no, type, interview_date, start_time,
      time_zone, duration_min, mode, status, coordinator_id, updated_by
    ) VALUES (
      v_int_id, v_sub_id, 1 + (v_i % 2), 'Technical',
      CURRENT_DATE + v_i, '10:00:00', 'America/New_York', 60, 'Video',
      'Scheduled', v_owner_id, v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 6. Offers (5) under module "Interviews & Offers"
  FOR v_i IN 1..5 LOOP
    v_off_id := format('52000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_sub_id := format('40000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_off_id, 'Interviews & Offers',
      format('Offer · %s', (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'C2C offer extended',
      (ARRAY['Accepted', 'Extended', 'Accepted', 'Accepted', 'Draft'])[v_i],
      v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_offers (
      record_id, submission_id, offer_date, engagement_type, pay_rate,
      rate_unit, bill_rate, start_date, work_mode, status, updated_by
    ) VALUES (
      v_off_id, v_sub_id, CURRENT_DATE, 'C2C', 85,
      'Hourly', 110, CURRENT_DATE + 14, 'Remote',
      (ARRAY['Accepted', 'Extended', 'Accepted', 'Accepted', 'Draft'])[v_i],
      v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 7. Placements (5)
  FOR v_i IN 1..5 LOOP
    v_plc_id  := format('60000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_off_id  := format('52000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_sub_id  := format('40000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_cand_id := format('20000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_req_id  := format('30000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_comp_id := format('10000000-0000-4000-8000-%s', lpad((1 + ((v_i - 1) % 3))::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_plc_id, 'Placements',
      format('Placement · %s', (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'Active contractor placement',
      'Active', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_placements (
      record_id, offer_id, submission_id, candidate_id, requirement_id, client_id,
      start_date, engagement_type, pay_rate, bill_rate, work_mode, status
    ) VALUES (
      v_plc_id, v_off_id, v_sub_id, v_cand_id, v_req_id, v_comp_id,
      CURRENT_DATE + 14, 'C2C', 85, 110, 'Remote', 'Active'
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 8. Bench (5)
  FOR v_i IN 1..5 LOOP
    v_bench_id := format('70000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_cand_id  := format('20000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_bench_id, 'Bench',
      format('Bench · %s', (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'Available for immediate marketing',
      'Available', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_bench_profiles (
      record_id, candidate_id, bench_start_date, skills, work_auth,
      location, availability, marketer_id, status, updated_by
    ) VALUES (
      v_bench_id, v_cand_id, CURRENT_DATE - (v_i * 3),
      (ARRAY['React, TypeScript, AWS', 'AWS, Terraform, Kubernetes', 'Java, Spring Boot, Kafka', 'Python, Snowflake, dbt', 'Playwright, Cypress, CI/CD'])[v_i],
      (ARRAY['US Citizen', 'Green Card', 'H-1B', 'H4 EAD', 'OPT'])[v_i],
      (ARRAY['Austin, TX', 'Atlanta, GA', 'Chicago, IL', 'San Jose, CA', 'Denver, CO'])[v_i],
      'Immediate', v_owner_id, 'Available', v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 9. Hotlists (5)
  v_all_cands := jsonb_build_array(
    '20000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000005'
  );
  FOR v_i IN 1..5 LOOP
    v_hot_id := format('80000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_hot_id, 'Hotlists',
      (ARRAY['Weekly React & UI Bench', 'AWS DevOps Specialists', 'Java Microservices Hotlist', 'Data Engineering Picks', 'QA Automation Bench'])[v_i],
      'Sample marketing hotlist',
      'Draft', v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_hotlists (
      record_id, title, description, criteria, candidate_ids, status, consent_confirmed, updated_by
    ) VALUES (
      v_hot_id,
      (ARRAY['Weekly React & UI Bench', 'AWS DevOps Specialists', 'Java Microservices Hotlist', 'Data Engineering Picks', 'QA Automation Bench'])[v_i],
      'Curated sample candidate list for vendor distribution.',
      'Active & available within 2 weeks',
      v_all_cands, 'Draft', true, v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 10. H1B Cases (5) — masked placeholder values only (no real PII)
  FOR v_i IN 1..5 LOOP
    v_h1b_id  := format('85000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_cand_id := format('20000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    v_comp_id := format('10000000-0000-4000-8000-%s', lpad((1 + ((v_i - 1) % 3))::text, 12, '0'));
    v_req_id  := format('30000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_h1b_id, 'H1B',
      format('H1B Case #%s · %s', v_i, (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i]),
      'Sample H1B transfer case',
      (ARRAY['Intake', 'LCA Pending', 'Filing', 'RFE', 'Approved'])[v_i],
      v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO ats_h1b_cases (
      record_id, candidate_id, owner_id, legal_name,
      encrypted_personal, masked_personal,
      visa_type, job_title, client_id, requirement_id, stage, updated_by
    ) VALUES (
      v_h1b_id, v_cand_id, v_owner_id,
      (ARRAY['Aarav Sharma', 'Maya Patel', 'Daniel Kim', 'Sophia Rivera', 'Liam Brooks'])[v_i],
      '{"version":1,"iv":"placeholder","tag":"placeholder","data":"placeholder"}'::jsonb,
      '{"date_of_birth":"••••-••-••","passport_no":"••••0000","ssn":"•••-••-0000"}'::jsonb,
      'H-1B',
      (ARRAY['Senior React Developer', 'Cloud DevOps Architect', 'Java Spring Lead', 'Snowflake Data Engineer', 'Playwright QA Lead'])[v_i],
      v_comp_id, v_req_id,
      (ARRAY['Intake', 'LCA Pending', 'Filing', 'RFE', 'Approved'])[v_i],
      v_owner_id
    ) ON CONFLICT (record_id) DO NOTHING;
  END LOOP;

  -- 11. My Work (5)
  FOR v_i IN 1..5 LOOP
    v_work_id := format('88000000-0000-4000-8000-%s', lpad(v_i::text, 12, '0'));
    INSERT INTO ats_records (id, module, name, detail, status, owner, created_by)
    VALUES (
      v_work_id, 'My Work',
      (ARRAY['Follow up with Acme hiring manager', 'Review Maya DevOps resume', 'Send RTR for Daniel Kim', 'Schedule Sophia technical round', 'Finalize Liam offer terms'])[v_i],
      'Sample daily recruiting task',
      (ARRAY['Open', 'In Progress', 'Open', 'Pending', 'Completed'])[v_i],
      v_owner_name, v_owner_id
    ) ON CONFLICT (id) DO NOTHING;
  END LOOP;
END $$;

-- Quick verification query: count records per module
SELECT module, COUNT(*) AS record_count
FROM public.ats_records
GROUP BY module
ORDER BY module;

