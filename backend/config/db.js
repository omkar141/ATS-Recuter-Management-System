import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";
import { wrapPgPool } from "../db/pg-adapter.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(currentDirectory, "../../.env") });

function getDatabaseOptions() {
  const value = process.env.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is missing. Copy .env.example to .env and configure your PostgreSQL connection.");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("DATABASE_URL must be a valid postgres:// connection URL.");
  }

  const validProtocols = new Set(["postgres:", "postgresql:"]);
  if (!validProtocols.has(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL must include a PostgreSQL scheme (postgres://), host, and database name.");
  }

  return {
    connectionString: value,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  };
}

const pgPool = new pg.Pool(getDatabaseOptions());
const pool = wrapPgPool(pgPool);

export { pool, pgPool };
