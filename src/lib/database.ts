import pg from "pg";
import { wrapPgPool } from "../../backend/db/pg-adapter.js";

function databasePoolOptions() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return {
      host: "127.0.0.1",
      port: 5432,
      user: "postgres",
      database: "staffflow_ats",
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  const connection = new URL(connectionString);
  if (connection.protocol !== "postgres:" && connection.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.");
  }
  const database = decodeURIComponent(connection.pathname.slice(1));
  if (!database) throw new Error("DATABASE_URL must include a database name.");

  return {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  };
}

const globalForPg = globalThis as unknown as { __staffflowPgPool?: pg.Pool };

export const databasePool = globalForPg.__staffflowPgPool ?? new pg.Pool(databasePoolOptions());
if (process.env.NODE_ENV !== "production") {
  globalForPg.__staffflowPgPool = databasePool;
}

export const db = wrapPgPool(databasePool);
