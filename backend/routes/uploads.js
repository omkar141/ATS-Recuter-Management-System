import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { parseResume, ResumeParseError } from "../lib/resume-parser.js";

const allowedTypes = new Map([
  ["application/pdf", ".pdf"],
  ["application/msword", ".doc"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
]);

export function createUploadsRouter(pool, requireSession, uploadDirectory) {
  const router = express.Router();
  router.use(requireSession);
  const storage = multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadDirectory),
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${allowedTypes.get(file.mimetype)}`),
  });
  const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
      if (!allowedTypes.has(file.mimetype)) {
        return callback(new Error("Only PDF, DOC, DOCX, JPEG, and PNG files are accepted."));
      }
      return callback(null, true);
    },
  });

  async function isProtectedH1BFile(id) {
    const [rows] = await pool.execute(
      "SELECT id FROM ats_h1b_documents WHERE JSON_UNQUOTE(JSON_EXTRACT(file, '$.id')) = ? LIMIT 1",
      [id],
    );
    return rows.length > 0;
  }

  router.post("/", upload.single("file"), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: "Select a file to upload." });

    const signature = Buffer.alloc(8);
    const fileHandle = await fs.open(req.file.path, "r");
    try {
      await fileHandle.read(signature, 0, signature.length, 0);
    } finally {
      await fileHandle.close();
    }

    const validSignature = req.file.mimetype === "application/pdf"
      ? signature.subarray(0, 5).toString() === "%PDF-"
      : req.file.mimetype === "application/msword"
        ? signature.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
        : req.file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          ? signature[0] === 0x50 && signature[1] === 0x4b
          : req.file.mimetype === "image/png"
            ? signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
            : signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
    if (!validSignature) {
      await fs.unlink(req.file.path);
      return res.status(400).json({ message: "The file contents do not match an allowed file type." });
    }

    const id = randomUUID();
    const originalName = path.basename(req.file.originalname.replaceAll("\\", "/")).slice(0, 255);
    try {
      await pool.execute(
        "INSERT INTO ats_uploads (id, stored_name, original_name, mime_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
        [id, req.file.filename, originalName, req.file.mimetype, req.file.size, req.session.user.id],
      );
    } catch (error) {
      await fs.unlink(req.file.path).catch(() => undefined);
      throw error;
    }

    return res.status(201).json({ id, name: originalName, mimeType: req.file.mimetype, size: req.file.size });
  });

  router.post("/:id/parse-resume", async (req, res) => {
    if (req.session.user.role !== "admin" && await isProtectedH1BFile(req.params.id)) {
      return res.status(404).json({ message: "Uploaded resume not found." });
    }
    const [rows] = await pool.execute(
      "SELECT stored_name, mime_type, file_size, uploaded_by FROM ats_uploads WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (rows.length === 0 || (rows[0].uploaded_by !== req.session.user.id && req.session.user.role !== "admin")) {
      return res.status(404).json({ message: "Uploaded resume not found." });
    }
    if (Number(rows[0].file_size) > 10 * 1024 * 1024) {
      return res.status(413).json({ message: "The resume exceeds the 10 MB limit." });
    }

    const filePath = path.join(uploadDirectory, path.basename(rows[0].stored_name));
    const file = await fs.readFile(filePath);
    try {
      const suggestions = await parseResume(file, rows[0].mime_type);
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
    const [rows] = await pool.execute(
      "SELECT stored_name, original_name FROM ats_uploads WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: "File not found." });

    const filePath = path.join(uploadDirectory, path.basename(rows[0].stored_name));
    await fs.access(filePath);
    return res.download(filePath, rows[0].original_name);
  });

  router.delete("/:id", async (req, res) => {
    if (req.session.user.role !== "admin" && await isProtectedH1BFile(req.params.id)) {
      return res.status(404).json({ message: "File not found." });
    }
    const [rows] = await pool.execute(
      "SELECT stored_name FROM ats_uploads WHERE id = ? LIMIT 1",
      [req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: "File not found." });

    await pool.execute("DELETE FROM ats_uploads WHERE id = ?", [req.params.id]);
    await fs.unlink(path.join(uploadDirectory, path.basename(rows[0].stored_name))).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    return res.status(204).end();
  });

  return router;
}
