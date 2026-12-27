import path from "node:path";
import express from "express";
import cors from "cors";
import { promises as fs } from "node:fs";
import { pool } from "./config/db.js";
import { createAuth } from "./auth.js";
import { requireAuth } from "./middleware/require-auth.js";
import { createRecordsRouter } from "./routes/records.js";
import { createUploadsRouter } from "./routes/uploads.js";

async function startServer() {
  const auth = await createAuth(pool);
  const app = express();
  const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? "./backend/uploads");
  await fs.mkdir(uploadDirectory, { recursive: true });
  const allowedOrigins = (process.env.CORS_ORIGINS ?? process.env.BETTER_AUTH_URL)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.disable("x-powered-by");
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    return res.json({ status: "ok" });
  });

  const requireSession = requireAuth(auth);
  app.use("/api/ats/records", createRecordsRouter(pool, requireSession));
  app.use("/api/ats/uploads", createUploadsRouter(pool, requireSession, uploadDirectory));

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof SyntaxError && "body" in error) {
      return res.status(400).json({ message: "Request body must contain valid JSON." });
    }
    if (error.name === "MulterError") {
      return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Maximum upload size is 10 MB." : "The file upload is invalid." });
    }
    if (error.message === "Only PDF, JPEG, and PNG files are accepted.") {
      return res.status(400).json({ message: error.message });
    }
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File not found." });
    }

    console.error("ATS API request failed.", error instanceof Error ? error.name : "UnknownError");
    return res.status(500).json({ message: "The request could not be completed." });
  });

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
