import { connection } from "next/server";

export async function GET() {
  await connection();
  if (process.env.API_URL) {
    return Response.json({ status: "configured", service: "ats-api" });
  }

  return Response.json(
    {
      status: "not_configured",
      message: "Set API_URL to the HTTPS URL of the deployed StaffFlow Express API.",
    },
    { status: 503 },
  );
}
