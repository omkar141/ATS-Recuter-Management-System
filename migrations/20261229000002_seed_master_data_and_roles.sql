-- Idempotent seed migration for StaffFlow ATS master data and default Recruiter role.

INSERT INTO ats_master_data (id, list_key, value, label, position)
SELECT gen_random_uuid()::text, s.list_key, elem.value, elem.value, (elem.ordinality - 1)::integer
FROM jsonb_each($$
{
  "company_type": ["Direct client", "Prime vendor", "Implementation partner", "MSP/VMS"],
  "company_status": ["Prospect", "Active", "On Hold", "Inactive"],
  "vendor_type": ["Prime", "Sub-vendor", "C2C employer"],
  "payment_terms": ["Net 15", "Net 30", "Net 45", "Net 60", "Net 90"],
  "contract_type": ["MSA", "NDA", "SOW", "Rate card"],
  "engagement_type": ["W2", "C2C", "C2H", "FTE"],
  "visa_type": ["US Citizen", "Green Card", "H-1B", "H4 EAD", "L2 EAD", "GC EAD", "OPT", "STEM OPT", "CPT", "TN", "Other"],
  "work_mode": ["Remote", "Hybrid", "Onsite"],
  "relocation": ["Yes", "No", "Negotiable"],
  "availability": ["Immediate", "1 week", "2 weeks", "30 days", "Other"],
  "candidate_source": ["LinkedIn", "Referral", "Job Board", "Career Site", "Direct Sourcing", "Other"],
  "document_type": ["Resume", "Work authorization", "Passport", "Certification", "Other"],
  "skills": ["Java", "JavaScript", "TypeScript", "React", "Node.js", "Python", "SQL", "AWS", "Azure", "DevOps", "Data Engineering", "QA Automation"],
  "yes_no": ["Yes", "No"],
  "country": ["United States", "Canada", "Mexico", "India", "United Kingdom", "Australia", "Germany", "France", "Japan", "Other"],
  "us_state": [
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC"
  ],
  "tier": ["1", "2", "3"]
}
$$::jsonb) AS s(list_key, vals)
CROSS JOIN LATERAL jsonb_array_elements_text(s.vals) WITH ORDINALITY AS elem(value, ordinality)
ON CONFLICT (list_key, value) DO NOTHING;

INSERT INTO ats_access_roles (role_key, name, description, permissions, is_system, updated_by)
VALUES (
  'recruiter',
  'Recruiter',
  'Standard recruiting workflow access.',
  '{
    "Clients & Vendors": ["view", "create", "edit"],
    "Candidates": ["view", "create", "edit"],
    "Requirements": ["view", "create", "edit"],
    "Submissions": ["view", "create", "edit"],
    "Interviews & Offers": ["view", "create", "edit"],
    "Bench": ["view", "create", "edit"],
    "Hotlists": ["view", "create", "edit"],
    "Placements": ["view", "edit"]
  }'::jsonb,
  TRUE,
  'system'
)
ON CONFLICT (role_key) DO NOTHING;

-- Assign default Recruiter role to existing non-admin users if the Better Auth user table exists.
DO $$
BEGIN
  IF to_regclass('public."user"') IS NOT NULL THEN
    INSERT INTO ats_user_access_roles (user_id, role_key, assigned_by)
    SELECT id, 'recruiter', 'system'
    FROM public."user"
    WHERE COALESCE(role, 'user') <> 'admin'
    ON CONFLICT (user_id) DO NOTHING;
  ELSIF to_regclass('auth."user"') IS NOT NULL THEN
    INSERT INTO ats_user_access_roles (user_id, role_key, assigned_by)
    SELECT id, 'recruiter', 'system'
    FROM auth."user"
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
END $$;

