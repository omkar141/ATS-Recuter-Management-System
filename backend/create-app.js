import path from "node:path";
import express from "express";
import cors from "cors";
import { requireAuth } from "./middleware/require-auth.js";
import { createCompaniesRouter } from "./routes/companies.js";
import { createCandidatesRouter } from "./routes/candidates.js";
import { createMasterDataRouter } from "./routes/master-data.js";
import { createFormConfigsRouter } from "./routes/form-configs.js";
import { createRequirementsRouter } from "./routes/requirements.js";
import { createSubmissionsRouter } from "./routes/submissions.js";
import { createH1BRouter } from "./routes/h1b.js";
import { createInterviewsRouter } from "./routes/interviews.js";
import { createOffersRouter } from "./routes/offers.js";
import { createPlacementFromOffer, createPlacementsRouter } from "./routes/placements.js";
import { createBenchRouter, createHotlistsRouter } from "./routes/bench-hotlists.js";
import { createRecordsRouter } from "./routes/records.js";
import { createUploadsRouter } from "./routes/uploads.js";
import { createAccessRouter } from "./routes/access.js";

export function createAtsApp({ pool, auth, uploadDirectory }) {
  const app = express();
  const resolvedUploadDir = path.resolve(/*turbopackIgnore: true*/ uploadDirectory ?? process.env.UPLOAD_DIR ?? "./backend/uploads");
  const allowedOrigins = (process.env.CORS_ORIGINS ?? process.env.BETTER_AUTH_URL ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.disable("x-powered-by");
  if (allowedOrigins.length > 0) {
    app.use(cors({ origin: allowedOrigins, credentials: true }));
  }
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => {
    await pool.query("SELECT 1");
    return res.json({ status: "ok", database: "postgresql" });
  });

  const requireSession = requireAuth(auth, pool);
  app.use("/api/ats/records", createRecordsRouter(pool, requireSession));
  app.use("/api/ats/requirements", createRequirementsRouter(pool, requireSession));
  app.use("/api/ats/submissions", createSubmissionsRouter(pool, requireSession));
  app.use("/api/ats/h1b", createH1BRouter(pool, requireSession));
  app.use("/api/ats/interviews", createInterviewsRouter(pool, requireSession));
  app.use("/api/ats/offers", createOffersRouter(pool, requireSession, { onStartPlacement: createPlacementFromOffer }));
  app.use("/api/ats/placements", createPlacementsRouter(pool, requireSession));
  app.use("/api/ats/bench", createBenchRouter(pool, requireSession));
  app.use("/api/ats/hotlists", createHotlistsRouter(pool, requireSession));
  app.use("/api/ats/companies", createCompaniesRouter(pool, requireSession));
  app.use("/api/ats/candidates", createCandidatesRouter(pool, requireSession));
  app.use("/api/ats/master-data", createMasterDataRouter(pool, requireSession));
  app.use("/api/ats/form-configs", createFormConfigsRouter(pool, requireSession));
  app.use("/api/ats/uploads", createUploadsRouter(pool, requireSession, resolvedUploadDir));
  app.use("/api/ats/access", createAccessRouter(pool, requireSession));

  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof SyntaxError && "body" in error) {
      return res.status(400).json({ message: "Request body must contain valid JSON." });
    }
    if (error.name === "MulterError") {
      return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Maximum upload size is 10 MB." : "The file upload is invalid." });
    }
    if (error.message === "Only PDF, DOC, DOCX, JPEG, and PNG files are accepted.") {
      return res.status(400).json({ message: error.message });
    }
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File not found." });
    }

    console.error(
      "ATS API request failed.",
      error instanceof Error ? error.name : "UnknownError",
      error?.code ?? "",
      error instanceof Error ? error.message : "",
    );
    const safeCode = typeof error?.code === "string" && /^[A-Z0-9_]{2,40}$/.test(error.code) ? error.code : undefined;
    const safeName = error instanceof Error && /^[A-Za-z0-9_]{2,40}$/.test(error.name) ? error.name : undefined;
    const rawMsg = error instanceof Error ? error.message : "";
    const isSafeDbMsg = rawMsg && !/postgres(ql)?:\/\/|mysql:\/\/|password|secret|token|apikey/i.test(rawMsg);
    return res.status(500).json({
      message: isSafeDbMsg ? `Could not save/load record: ${rawMsg.slice(0, 180)}` : "The request could not be completed.",
      ...(safeCode ? { code: safeCode } : {}),
      ...(safeName ? { errorType: safeName } : {}),
    });
  });

  return app;
}

