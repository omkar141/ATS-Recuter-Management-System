import { connection } from "next/server";
import { db } from "@/lib/database";

export async function GET() {
  await connection();
  if (!process.env.DATABASE_URL) {
    return Response.json(
      {
        status: "not_configured",
        message: "Set DATABASE_URL to your PostgreSQL 17 connection string.",
      },
      { status: 503 },
    );
  }

  try {
    await db.execute("SELECT 1");
    return Response.json({ status: "ok", database: "postgresql" });
  } catch {
    return Response.json(
      {
        status: "unavailable",
        message: "Database connectivity check failed.",
      },
      { status: 503 },
    );
  }
}
