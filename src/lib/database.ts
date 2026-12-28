import { createPool } from "mysql2/promise";

function databasePoolOptions() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return {
      host: "127.0.0.1",
      user: "root",
      database: "staffflow_ats",
      timezone: "Z",
      waitForConnections: true,
      connectionLimit: 10,
    };
  }

  const connection = new URL(connectionString);
  if (connection.protocol !== "mysql:") throw new Error("DATABASE_URL must use the mysql:// scheme.");
  const database = decodeURIComponent(connection.pathname.slice(1));
  if (!database) throw new Error("DATABASE_URL must include a database name.");

  return {
    host: connection.hostname,
    port: connection.port ? Number(connection.port) : 3306,
    user: decodeURIComponent(connection.username),
    password: decodeURIComponent(connection.password),
    database,
    timezone: "Z",
    waitForConnections: true,
    connectionLimit: 10,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  };
}

export const databasePool = createPool(databasePoolOptions());
