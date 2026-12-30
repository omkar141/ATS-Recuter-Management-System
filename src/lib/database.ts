import pg from "pg";
import { wrapPgPool } from "../../backend/db/pg-adapter.js";

function databasePoolOptions(): pg.PoolConfig {
  const connectionString = process.env.DATABASE_URL;
  const host = process.env.PGHOST || process.env.AMPLIFY_DATABASE_HOST;

  // Prefer explicit PGHOST / AMPLIFY_DATABASE_HOST if DATABASE_URL is missing or still a legacy mysql:// URL.
  const isValidPgUrl = (() => {
    if (!connectionString) return false;
    try {
      const parsed = new URL(connectionString);
      return parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
    } catch {
      return false;
    }
  })();

  if (!isValidPgUrl && host) {
    return {
      host,
      port: Number(process.env.PGPORT || process.env.AMPLIFY_DATABASE_PORT || 5432),
      database: process.env.PGDATABASE || process.env.AMPLIFY_DATABASE_NAME || "postgres",
      user: process.env.PGUSER || process.env.AMPLIFY_DATABASE_USER,
      password: process.env.PGPASSWORD || process.env.AMPLIFY_DATABASE_PASSWORD,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ...(process.env.DATABASE_SSL !== "false" ? { ssl: { rejectUnauthorized: true } } : {}),
    };
  }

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

  let connection: URL;
  try {
    connection = new URL(connectionString);
  } catch {
    const err = new Error("DATABASE_URL is not a valid URL.") as Error & { code?: string };
    err.code = "INVALID_DATABASE_URL";
    throw err;
  }

  if (connection.protocol !== "postgres:" && connection.protocol !== "postgresql:") {
    const err = new Error("DATABASE_URL must use the postgres:// or postgresql:// scheme.") as Error & { code?: string };
    err.code = "INVALID_DATABASE_URL_SCHEME";
    throw err;
  }
  const database = decodeURIComponent(connection.pathname.slice(1));
  if (!database) {
    const err = new Error("DATABASE_URL must include a database name.") as Error & { code?: string };
    err.code = "MISSING_DATABASE_NAME";
    throw err;
  }

  const isRemoteHost = connection.hostname !== "localhost" && connection.hostname !== "127.0.0.1";
  const hasExplicitSslMode = connection.searchParams.has("sslmode");
  const useSsl = process.env.DATABASE_SSL === "true"
    || (!hasExplicitSslMode && process.env.DATABASE_SSL !== "false" && process.env.NODE_ENV === "production" && isRemoteHost);

  return {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

const globalForPg = globalThis as unknown as {
  __staffflowPgPool?: pg.Pool;
  __staffflowDbAdapter?: ReturnType<typeof wrapPgPool>;
};

export function getDatabasePool(): pg.Pool {
  if (!globalForPg.__staffflowPgPool) {
    globalForPg.__staffflowPgPool = new pg.Pool(databasePoolOptions());
  }
  return globalForPg.__staffflowPgPool;
}

function getDbAdapter() {
  if (!globalForPg.__staffflowDbAdapter) {
    globalForPg.__staffflowDbAdapter = wrapPgPool(getDatabasePool());
  }
  return globalForPg.__staffflowDbAdapter;
}

// Lazy proxy so importing databasePool during `next build` page-data collection
// does not validate or connect to DATABASE_URL at build time.
export const databasePool = new Proxy({} as pg.Pool, {
  get(_target, prop) {
    const pool = getDatabasePool();
    const value = Reflect.get(pool, prop, pool);
    return typeof value === "function" ? value.bind(pool) : value;
  },
});

export const db = {
  get raw() {
    return getDatabasePool();
  },
  query: (sql: string, params: unknown[] = []) => getDbAdapter().query(sql, params),
  execute: (sql: string, params: unknown[] = []) => getDbAdapter().execute(sql, params),
  getConnection: () => getDbAdapter().getConnection(),
  end: () => (globalForPg.__staffflowPgPool ? globalForPg.__staffflowPgPool.end() : Promise.resolve()),
};
