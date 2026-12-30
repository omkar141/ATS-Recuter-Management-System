-- Assign default Recruiter role to existing users in AWS Amplify Gen 3 auth."user" table
-- without modifying the previously applied 20261229000002_seed_master_data_and_roles migration.
DO $$
BEGIN
  IF to_regclass('auth."user"') IS NOT NULL THEN
    INSERT INTO ats_user_access_roles (user_id, role_key, assigned_by)
    SELECT id, 'recruiter', 'system'
    FROM auth."user"
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
END $$;

