import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pgPool } from "../config/db.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(currentDirectory, "../../migrations");

async function migrate() {
  const client = await pgPool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ats_schema_migrations (
        filename VARCHAR(255) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      )
    `);

    const entries = (await fs.readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    for (const filename of entries) {
      const existing = await client.query(
        "SELECT 1 FROM ats_schema_migrations WHERE filename = $1 LIMIT 1",
        [filename],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        console.log(`Skipping already applied migration: ${filename}`);
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDirectory, filename), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO ats_schema_migrations (filename) VALUES ($1)", [filename]);
        await client.query("COMMIT");
        console.log(`Applied migration: ${filename}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }

    console.log("PostgreSQL ATS migrations are up to date.");
  } finally {
    client.release();
    await pgPool.end();
  }
}

migrate().catch(async (error) => {
  console.error("ATS PostgreSQL migration failed.", error instanceof Error ? error.message : "UnknownError");
  await pgPool.end().catch(() => undefined);
  process.exitCode = 1;
});
