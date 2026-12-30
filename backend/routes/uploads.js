import { randomUUID } from "node:crypto";
import path from "node:path";
import express from "express";
import multer from "multer";
import { parseResume, ResumeParseError } from "../lib/resume-parser.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import {
  createDownloadUrl,
  deleteUploadedObject,
  getUploadedObjectBuffer,
  isS3StorageConfigured,
  putUploadedObject,
} from "../lib/storage.js";

const allowedTypes = new Map([
  ["application/pdf", ".pdf"],
  ["application/msword", ".doc"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
]);

function hasValidMagicBytes(buffer, mimeType) {
  const signature = buffer.subarray(0, 8);
  return mimeType === "application/pdf"
    ? signature.subarray(0, 5).toString() === "%PDF-"
    : mimeType === "application/msword"
      ? signature.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
      : mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ? signature[0] === 0x50 && signature[1] === 0x4b
        : mimeType === "image/png"
          ? signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
          : signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
}

export function createUploadsRouter(pool, requireSession, uploadDirectory) {
  const router = express.Router();
  router.use(requireSession);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
      if (!allowedTypes.has(file.mimetype)) {
        return callback(new Error("Only PDF, DOC, DOCX, JPEG, and PNG files are accepted."));
      }
      return callback(null, true);
    },
  });

  async function isProtectedH1BFile(id) {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data } = await client
        .from("ats_h1b_documents")
        .select("id")
        .filter("file->>id", "eq", id)
        .limit(1);
      return Array.isArray(data) && data.length > 0;
    }
    const [rows] = await pool.execute(
      "SELECT id FROM ats_h1b_documents WHERE file->>'id' = ? LIMIT 1",
      [id],
    );
    return rows.length > 0;
  }

  async function findUploadById(id) {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data, error } = await client
        .from("ats_uploads")
        .select("stored_name, original_name, mime_type, file_size, uploaded_by")
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message || "Failed to load uploaded file metadata.");
      return data ?? null;
    }
    const [rows] = await pool.execute(
      "SELECT stored_name, original_name, mime_type, file_size, uploaded_by FROM ats_uploads WHERE id = ? LIMIT 1",
      [id],
    );
    return rows[0] ?? null;
  }

  router.post("/", upload.single("file"), async (req, res) => {
    if (!req.file || !req.file.buffer) return res.status(400).json({ message: "Select a file to upload." });

    if (!hasValidMagicBytes(req.file.buffer, req.file.mimetype)) {
      return res.status(400).json({ message: "The file contents do not match an allowed file type." });
    }

    const id = randomUUID();
    const storedName = `${randomUUID()}${allowedTypes.get(req.file.mimetype)}`;
    const originalName = path.basename(req.file.originalname.replaceAll("\\", "/")).slice(0, 255);

    await putUploadedObject({
      storedName,
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
      uploadDirectory,
    });

    try {
      if (isAmplifyDataApiEnabled()) {
        const client = getAmplifyServiceClient();
        const { error } = await client.from("ats_uploads").insert({
          id,
          stored_name: storedName,
          original_name: originalName,
          mime_type: req.file.mimetype,
          file_size: req.file.size,
          uploaded_by: req.session.user.id,
        });
        if (error) throw new Error(error.message || "Failed to save upload record.");
      } else {
        await pool.execute(
          "INSERT INTO ats_uploads (id, stored_name, original_name, mime_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
          [id, storedName, originalName, req.file.mimetype, req.file.size, req.session.user.id],
        );
      }
    } catch (error) {
      await deleteUploadedObject({ storedName, uploadDirectory }).catch(() => undefined);
      throw error;
    }

    return res.status(201).json({ id, name: originalName, mimeType: req.file.mimetype, size: req.file.size });
  });

  router.post("/:id/parse-resume", async (req, res) => {
    if (req.session.user.role !== "admin" && await isProtectedH1BFile(req.params.id)) {
      return res.status(404).json({ message: "Uploaded resume not found." });
    }
    const row = await findUploadById(req.params.id);
    if (!row || (row.uploaded_by !== req.session.user.id && req.session.user.role !== "admin")) {
      return res.status(404).json({ message: "Uploaded resume not found." });
    }
    if (Number(row.file_size) > 10 * 1024 * 1024) {
      return res.status(413).json({ message: "The resume exceeds the 10 MB limit." });
    }

    const file = await getUploadedObjectBuffer({ storedName: row.stored_name, uploadDirectory });
    try {
      const suggestions = await parseResume(file, row.mime_type);
      return res.json({ suggestions });
    } catch (error) {
      if (error instanceof ResumeParseError) {
        return res.status(422).json({ message: error.message });
      }
      throw error;
    }
  });

  router.get("/:id", async (req, res) => {
    if (req.session.user.role !== "admin" && await isProtectedH1BFile(req.params.id)) {
      return res.status(404).json({ message: "File not found." });
    }
    const row = await findUploadById(req.params.id);
    if (!row) return res.status(404).json({ message: "File not found." });

    if (isS3StorageConfigured()) {
      const signedUrl = await createDownloadUrl({
        storedName: row.stored_name,
        originalName: row.original_name,
      });
      if (signedUrl) {
        return res.redirect(302, signedUrl);
      }
    }

    const file = await getUploadedObjectBuffer({ storedName: row.stored_name, uploadDirectory });
    const safeName = path.basename(row.original_name).replaceAll('"', "");
    res.setHeader("Content-Type", row.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    return res.send(file);
  });

  router.delete("/:id", async (req, res) => {
    if (req.session.user.role !== "admin" && await isProtectedH1BFile(req.params.id)) {
      return res.status(404).json({ message: "File not found." });
    }
    const row = await findUploadById(req.params.id);
    if (!row) return res.status(404).json({ message: "File not found." });

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { error } = await client.from("ats_uploads").delete().eq("id", req.params.id);
      if (error) throw new Error(error.message || "Failed to delete upload metadata.");
    } else {
      await pool.execute("DELETE FROM ats_uploads WHERE id = ?", [req.params.id]);
    }
    await deleteUploadedObject({ storedName: row.stored_name, uploadDirectory });
    return res.status(204).end();
  });

  return router;
}
