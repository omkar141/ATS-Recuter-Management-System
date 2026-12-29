import path from "node:path";
import { promises as fs } from "node:fs";
import { pool, pgPool } from "./config/db.js";
import { createAuth } from "./auth.js";
import { createAtsApp } from "./create-app.js";

async function startServer() {
  const auth = await createAuth(pgPool);
  const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? "./backend/uploads");
  if (!process.env.S3_BUCKET) {
    await fs.mkdir(uploadDirectory, { recursive: true });
  }
  const app = createAtsApp({ pool, auth, uploadDirectory });

  const port = Number(process.env.API_PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("API_PORT must be a valid TCP port.");
  }
  app.listen(port, () => {
    console.log(`StaffFlow API listening on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error("StaffFlow API startup failed.", error instanceof Error ? error.message : "UnknownError");
  process.exitCode = 1;
});
