import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../config/db.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const schema = await fs.readFile(path.resolve(currentDirectory, "../db/schema.sql"), "utf8");
  const statements = schema.split(";").map((statement) => statement.trim()).filter(Boolean);

  for (const statement of statements) {
    await pool.query(statement);
  }

  // Safe additive migrations for existing databases
  const [customFieldCols] = await pool.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ats_records' AND COLUMN_NAME = 'custom_fields'",
  );
  if (customFieldCols.length === 0) {
    await pool.query("ALTER TABLE ats_records ADD COLUMN custom_fields JSON NULL AFTER created_by");
  }
  const [benchCols] = await pool.query(
    "SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ats_bench_profiles' AND COLUMN_NAME = 'candidate_id'",
  );
  if (benchCols.length > 0 && benchCols[0].IS_NULLABLE === "NO") {
    await pool.query("ALTER TABLE ats_bench_profiles MODIFY COLUMN candidate_id CHAR(36) NULL");
  }

  const masterData = JSON.parse(await fs.readFile(path.resolve(currentDirectory, "../db/master-data-seed.json"), "utf8"));
  for (const [listKey, values] of Object.entries(masterData)) {
    for (const [position, value] of values.entries()) {
      await pool.execute(
        "INSERT IGNORE INTO ats_master_data (id, list_key, value, label, position) VALUES (UUID(), ?, ?, ?, ?)",
        [listKey, value, value, position],
      );
    }
  }
  const standardPermissions = JSON.stringify({
    "Clients & Vendors": ["view", "create", "edit"], Candidates: ["view", "create", "edit"],
    Requirements: ["view", "create", "edit"], Submissions: ["view", "create", "edit"],
    "Interviews & Offers": ["view", "create", "edit"], Bench: ["view", "create", "edit"],
    Hotlists: ["view", "create", "edit"], Placements: ["view", "edit"],
  });
  await pool.execute(
    "INSERT IGNORE INTO ats_access_roles (role_key, name, description, permissions, is_system, updated_by) VALUES (?, ?, ?, ?, TRUE, 'system')",
    ["recruiter", "Recruiter", "Standard recruiting workflow access.", standardPermissions],
  );
  await pool.execute(
    "INSERT IGNORE INTO ats_user_access_roles (user_id, role_key, assigned_by) SELECT id, 'recruiter', 'system' FROM `user` WHERE role <> 'admin'",
  );
  await pool.end();
  console.log("ATS business tables and initial master data are ready.");
}

migrate().catch(async (error) => {
  console.error("ATS database migration failed.", error instanceof Error ? error.message : "UnknownError");
  await pool.end().catch(() => undefined);
  process.exitCode = 1;
});
