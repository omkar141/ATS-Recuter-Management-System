import { randomUUID } from "node:crypto";
import express from "express";

const MODULES = new Set([
  "My Work",
  "Requirements",
  "Candidates",
  "Submissions",
  "Interviews & Offers",
  "Clients & Vendors",
  "Bench",
  "Hotlists",
  "H1B",
  "Placements",
  "Reports",
  "Admin",
]);

const selectRecord = `
  SELECT id, module, name, detail, email, status, owner, updated_at AS updated
  FROM ats_records
`;

function recordFromRow(row) {
  return {
    ...row,
    updated: row.updated instanceof Date ? row.updated.toISOString() : row.updated,
  };
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function createRecordsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);

  router.get("/", async (req, res) => {
    const moduleName = req.query.module;
    if (typeof moduleName !== "string" || !MODULES.has(moduleName)) {
      return res.status(400).json({ message: "Choose a valid ATS module." });
    }

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const values = [moduleName];
    let query = `${selectRecord} WHERE module = ?`;
    if (search) {
      query += " AND (name LIKE ? OR detail LIKE ? OR email LIKE ? OR status LIKE ?)";
      const like = `%${search.slice(0, 100)}%`;
      values.push(like, like, like, like);
    }
    query += " ORDER BY updated_at DESC LIMIT 500";

    const [rows] = await pool.execute(query, values);
    return res.json(rows.map(recordFromRow));
  });

  router.get("/:id", async (req, res) => {
    const [rows] = await pool.execute(`${selectRecord} WHERE id = ? LIMIT 1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Record not found." });
    return res.json(recordFromRow(rows[0]));
  });

  router.post("/", async (req, res) => {
    const { module, name, detail = "", email = "", status = "New" } = req.body ?? {};
    if (!MODULES.has(module) || typeof name !== "string" || name.trim().length < 1 || name.trim().length > 200) {
      return res.status(400).json({ message: "A valid module and record name are required." });
    }
    if (typeof detail !== "string" || detail.length > 5000 || typeof email !== "string" || email.length > 254) {
      return res.status(400).json({ message: "Record details or email are invalid." });
    }
    if (email && !validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
    if (typeof status !== "string" || status.trim().length < 1 || status.length > 100) {
      return res.status(400).json({ message: "A valid record status is required." });
    }

    const id = randomUUID();
    const owner = req.session.user.name;
    await pool.execute(
      "INSERT INTO ats_records (id, module, name, detail, email, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, module, name.trim(), detail.trim(), email || null, status.trim(), owner, req.session.user.id],
    );
    const [rows] = await pool.execute(`${selectRecord} WHERE id = ? LIMIT 1`, [id]);
    return res.status(201).json(recordFromRow(rows[0]));
  });

  router.patch("/:id", async (req, res) => {
    const editable = ["name", "detail", "email", "status"];
    const entries = Object.entries(req.body ?? {}).filter(([key]) => editable.includes(key));
    if (entries.length === 0) return res.status(400).json({ message: "Provide at least one editable record field." });

    for (const [key, value] of entries) {
      const maxLength = key === "detail" ? 5000 : key === "name" ? 200 : key === "email" ? 254 : 100;
      if (typeof value !== "string" || value.length > maxLength || ((key === "name" || key === "status") && !value.trim())) {
        return res.status(400).json({ message: `The ${key} field is invalid.` });
      }
      if (key === "email" && value && !validEmail(value)) {
        return res.status(400).json({ message: "Enter a valid email address." });
      }
    }

    const [existing] = await pool.execute("SELECT id FROM ats_records WHERE id = ? LIMIT 1", [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ message: "Record not found." });

    const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(", ");
    const values = entries.map(([key, value]) => (
      key === "name" ? value.trim() : key === "email" && !value ? null : value
    ));
    await pool.execute(`UPDATE ats_records SET ${setClause} WHERE id = ?`, [...values, req.params.id]);
    const [rows] = await pool.execute(`${selectRecord} WHERE id = ? LIMIT 1`, [req.params.id]);
    return res.json(recordFromRow(rows[0]));
  });

  router.delete("/:id", async (req, res) => {
    const [result] = await pool.execute("DELETE FROM ats_records WHERE id = ?", [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Record not found." });
    return res.status(204).end();
  });

  return router;
}
