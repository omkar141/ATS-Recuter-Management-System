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
  await pool.end();
  console.log("ATS business tables are ready.");
}

migrate().catch(async (error) => {
  console.error("ATS database migration failed.", error instanceof Error ? error.message : "UnknownError");
  await pool.end().catch(() => undefined);
  process.exitCode = 1;
});
