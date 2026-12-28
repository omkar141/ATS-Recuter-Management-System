import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";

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
const SPECIALIZED_MODULES = new Set([
  "Candidates", "Clients & Vendors", "Requirements", "Submissions", "Interviews & Offers", "Placements", "Bench", "Hotlists", "H1B",
]);

const selectRecord = `
  SELECT r.id, r.module, r.name, r.detail, r.email, r.status, r.owner, r.updated_at AS updated,
    c.entity_type
  FROM ats_records r
  LEFT JOIN ats_companies c ON c.record_id = r.id
`;

function moduleAllowed(req, moduleName, action) {
  if (!req.accessPermissions || req.session?.user?.role === "admin") return true;
  const allowed = req.accessPermissions[moduleName] ?? [];
  return allowed.includes("manage") || allowed.includes(action);
}

function recordFromRow(row) {
  return {
    ...row,
    updated: row.updated instanceof Date ? row.updated.toISOString() : row.updated,
  };
}

function activityFromRow(row) {
  return {
    id: row.id,
    action: row.action,
    actor: row.actor,
    changes: typeof row.changes === "string" ? JSON.parse(row.changes) : row.changes,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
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
    if (moduleName === "H1B" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    }
    if (!moduleAllowed(req, moduleName, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${moduleName}.` });

    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const values = [moduleName];
    let query = `${selectRecord} WHERE r.module = ?`;
    if (search) {
      query += " AND (r.name LIKE ? OR r.detail LIKE ? OR r.email LIKE ? OR r.status LIKE ?)";
      const like = `%${search.slice(0, 100)}%`;
      values.push(like, like, like, like);
    }
    query += " ORDER BY r.updated_at DESC LIMIT 500";

    const [rows] = await pool.execute(query, values);
    return res.json(rows.map(recordFromRow));
  });

  router.get("/:id", async (req, res) => {
    const [rows] = await pool.execute(`${selectRecord} WHERE r.id = ? LIMIT 1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Record not found." });
    if (rows[0].module === "H1B" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    }
    if (!moduleAllowed(req, rows[0].module, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${rows[0].module}.` });
    return res.json(recordFromRow(rows[0]));
  });

  router.get("/:id/activity", async (req, res) => {
    const [records] = await pool.execute("SELECT id, module FROM ats_records WHERE id = ? LIMIT 1", [req.params.id]);
    if (records.length === 0) return res.status(404).json({ message: "Record not found." });
    if (records[0].module === "H1B" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    }
    if (!moduleAllowed(req, records[0].module, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${records[0].module}.` });

    const [rows] = await pool.execute(
      "SELECT id, action, actor_name AS actor, changes, created_at AS createdAt FROM ats_record_activity WHERE record_id = ? ORDER BY created_at DESC LIMIT 100",
      [req.params.id],
    );
    return res.json(rows.map(activityFromRow));
  });

  router.post("/", async (req, res) => {
    const { module, name, detail = "", email = "", status = "New" } = req.body ?? {};
    if (!MODULES.has(module) || typeof name !== "string" || name.trim().length < 1 || name.trim().length > 200) {
      return res.status(400).json({ message: "A valid module and record name are required." });
    }
    if (SPECIALIZED_MODULES.has(module)) {
      return res.status(409).json({ message: "Use the module-specific form to create this record." });
    }
    if (!moduleAllowed(req, module, "create")) return res.status(403).json({ message: `Your assigned role does not allow create access to ${module}.` });
    if (typeof detail !== "string" || detail.length > 5000 || typeof email !== "string" || email.length > 254) {
      return res.status(400).json({ message: "Record details or email are invalid." });
    }
    if (email && !validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
    if (typeof status !== "string" || status.trim().length < 1 || status.length > 100) {
      return res.status(400).json({ message: "A valid record status is required." });
    }

    const id = randomUUID();
    const owner = req.session.user.name;
    const normalizedRecord = {
      name: name.trim(),
      detail: detail.trim(),
      email: email.trim() || null,
      status: status.trim(),
    };
    const changes = Object.fromEntries(
      Object.entries(normalizedRecord).map(([key, value]) => [key, { from: null, to: value }]),
    );
    await withTransaction(pool, async (connection) => {
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, email, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [id, module, normalizedRecord.name, normalizedRecord.detail, normalizedRecord.email, normalizedRecord.status, owner, req.session.user.id],
      );
      await insertRecordActivity(connection, {
        recordId: id,
        module,
        action: "created",
        actorId: req.session.user.id,
        actorName: owner,
        changes,
      });
    });
    const [rows] = await pool.execute(`${selectRecord} WHERE r.id = ? LIMIT 1`, [id]);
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

    const changed = await withTransaction(pool, async (connection) => {
      const [existing] = await connection.execute(
        "SELECT id, module, name, detail, email, status FROM ats_records WHERE id = ? LIMIT 1 FOR UPDATE",
        [req.params.id],
      );
      if (existing.length === 0) return null;
      if (existing[0].module === "H1B" && req.session.user.role !== "admin") return { forbidden: true };
      if (!moduleAllowed(req, existing[0].module, "edit")) return { forbidden: true };
      if (SPECIALIZED_MODULES.has(existing[0].module)) return { specialized: true };

      const values = Object.fromEntries(entries.map(([key, value]) => [
        key,
        key === "email" ? value.trim() || null : value.trim(),
      ]));
      const changes = {};
      for (const [key, value] of Object.entries(values)) {
        const previous = existing[0][key] ?? null;
        if (previous !== value) changes[key] = { from: previous, to: value };
      }

      if (Object.keys(changes).length === 0) return true;

      const setClause = Object.keys(changes).map((key) => `\`${key}\` = ?`).join(", ");
      await connection.execute(
        `UPDATE ats_records SET ${setClause} WHERE id = ?`,
        [...Object.keys(changes).map((key) => values[key]), req.params.id],
      );
      await insertRecordActivity(connection, {
        recordId: req.params.id,
        module: existing[0].module,
        action: "updated",
        actorId: req.session.user.id,
        actorName: req.session.user.name,
        changes,
      });
      return true;
    });
    if (!changed) return res.status(404).json({ message: "Record not found." });
    if (changed.forbidden) return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    if (changed.specialized) return res.status(409).json({ message: "Use the module-specific form to update this record." });

    const [rows] = await pool.execute(`${selectRecord} WHERE r.id = ? LIMIT 1`, [req.params.id]);
    return res.json(recordFromRow(rows[0]));
  });

  router.delete("/:id", async (req, res) => {
    const [existing] = await pool.execute("SELECT module FROM ats_records WHERE id = ? LIMIT 1", [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ message: "Record not found." });
    if (existing[0].module === "H1B" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    }
    if (!moduleAllowed(req, existing[0].module, "delete")) return res.status(403).json({ message: `Your assigned role does not allow delete access to ${existing[0].module}.` });
    if (SPECIALIZED_MODULES.has(existing[0].module)) {
      return res.status(409).json({ message: "This module does not support generic record deletion." });
    }
    const [result] = await pool.execute("DELETE FROM ats_records WHERE id = ?", [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Record not found." });
    return res.status(204).end();
  });

  return router;
}
