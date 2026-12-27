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
  const masterData = JSON.parse(await fs.readFile(path.resolve(currentDirectory, "../db/master-data-seed.json"), "utf8"));
  for (const [listKey, values] of Object.entries(masterData)) {
    for (const [position, value] of values.entries()) {
      await pool.execute(
        "INSERT IGNORE INTO ats_master_data (id, list_key, value, label, position) VALUES (UUID(), ?, ?, ?, ?)",
        [listKey, value, value, position],
      );
    }
  }
  await pool.end();
  console.log("ATS business tables and initial master data are ready.");
}

migrate().catch(async (error) => {
  console.error("ATS database migration failed.", error instanceof Error ? error.message : "UnknownError");
  await pool.end().catch(() => undefined);
  process.exitCode = 1;
});
