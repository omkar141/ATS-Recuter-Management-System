import { randomUUID } from "node:crypto";
import express from "express";
import { isPgUniqueViolation } from "../db/pg-adapter.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";

function isAdministrator(req) {
  return req.session?.user?.role === "admin";
}

function throwIfDataError(error, fallback) {
  if (!error) return;
  const err = new Error(error.message || fallback);
  err.code = error.code;
  throw err;
}

export function createMasterDataRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);

  router.get("/", async (req, res) => {
    const key = typeof req.query.key === "string" ? req.query.key.trim() : "";
    const includeInactive = req.query.includeInactive === "true" && isAdministrator(req);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      let builder = client
        .from("ats_master_data")
        .select("id, list_key, value, label, position, is_active")
        .order("list_key", { ascending: true })
        .order("position", { ascending: true })
        .order("label", { ascending: true });
      if (!includeInactive) builder = builder.eq("is_active", true);
      if (key) builder = builder.eq("list_key", key);
      const { data: rows, error } = await builder;
      throwIfDataError(error, "Failed to load master data.");
      const mapped = (rows ?? []).map((row) => ({
        id: row.id,
        key: row.list_key,
        value: row.value,
        label: row.label,
        position: row.position,
        is_active: Boolean(row.is_active),
      }));
      if (key) return res.json(mapped);
      const lists = {};
      for (const row of mapped) {
        lists[row.key] ??= [];
        lists[row.key].push({ id: row.id, value: row.value, label: row.label, is_active: row.is_active });
      }
      return res.json(lists);
    }

    const values = [];
    let query = "SELECT id, list_key AS `key`, value, label, position, is_active FROM ats_master_data WHERE 1 = 1";
    if (!includeInactive) query += " AND is_active = TRUE";
    if (key) {
      query += " AND list_key = ?";
      values.push(key);
    }
    query += " ORDER BY list_key, position, label";
    const [rows] = await pool.execute(query, values);
    if (key) return res.json(rows);

    const lists = {};
    for (const row of rows) {
      lists[row.key] ??= [];
      lists[row.key].push({ id: row.id, value: row.value, label: row.label, is_active: Boolean(row.is_active) });
    }
    return res.json(lists);
  });

  router.post("/", async (req, res) => {
    if (!isAdministrator(req)) return res.status(403).json({ message: "Only administrators can manage master data." });
    const { key, value, label = value } = req.body ?? {};
    if (typeof key !== "string" || !/^[a-z][a-z0-9_]{1,79}$/.test(key)
      || typeof value !== "string" || !value.trim() || value.trim().length > 255
      || typeof label !== "string" || !label.trim() || label.trim().length > 255) {
      return res.status(400).json({ message: "Enter a valid list key, value, and label." });
    }
    const normalizedKey = key.trim().toLowerCase();
    const normalizedValue = value.trim();
    const normalizedLabel = label.trim();
    const id = randomUUID();

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existingRows, error: listErr } = await client
        .from("ats_master_data")
        .select("value, label, position")
        .eq("list_key", normalizedKey);
      throwIfDataError(listErr, "Failed to validate master data list.");
      const duplicate = (existingRows ?? []).some(
        (r) => r.value.toLowerCase() === normalizedValue.toLowerCase() || r.label.toLowerCase() === normalizedLabel.toLowerCase(),
      );
      if (duplicate) {
        return res.status(409).json({ message: "That value or label already exists in this dropdown list." });
      }
      const nextPosition = (existingRows ?? []).reduce((max, r) => Math.max(max, Number(r.position ?? -1)), -1) + 1;
      const { error: insErr } = await client
        .from("ats_master_data")
        .insert({ id, list_key: normalizedKey, value: normalizedValue, label: normalizedLabel, position: nextPosition, is_active: true });
      if (isPgUniqueViolation(insErr)) return res.status(409).json({ message: "That value already exists in this list." });
      throwIfDataError(insErr, "Failed to add master data value.");
      return res.status(201).json({ id, key: normalizedKey, value: normalizedValue, label: normalizedLabel, is_active: true });
    }

    const [existingRows] = await pool.execute(
      "SELECT id FROM ats_master_data WHERE list_key = ? AND (LOWER(value) = LOWER(?) OR LOWER(label) = LOWER(?)) LIMIT 1",
      [normalizedKey, normalizedValue, normalizedLabel],
    );
    if (existingRows.length > 0) {
      return res.status(409).json({ message: "That value or label already exists in this dropdown list." });
    }
    const [positionRows] = await pool.execute(
      "SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM ats_master_data WHERE list_key = ?",
      [normalizedKey],
    );
    try {
      await pool.execute(
        "INSERT INTO ats_master_data (id, list_key, value, label, position) VALUES (?, ?, ?, ?, ?)",
        [id, normalizedKey, normalizedValue, normalizedLabel, positionRows[0].next_position],
      );
    } catch (error) {
      if (isPgUniqueViolation(error)) return res.status(409).json({ message: "That value already exists in this list." });
      throw error;
    }
    return res.status(201).json({ id, key: normalizedKey, value: normalizedValue, label: normalizedLabel, is_active: true });
  });

  router.patch("/:id", async (req, res) => {
    if (!isAdministrator(req)) return res.status(403).json({ message: "Only administrators can manage master data." });
    const entries = Object.entries(req.body ?? {}).filter(([key]) => ["label", "position", "is_active"].includes(key));
    if (entries.length === 0) return res.status(400).json({ message: "Provide a label, position, or active state." });
    for (const [key, value] of entries) {
      if (key === "label" && (typeof value !== "string" || !value.trim() || value.length > 255)) {
        return res.status(400).json({ message: "Enter a valid label." });
      }
      if (key === "position" && (!Number.isInteger(value) || value < 0)) {
        return res.status(400).json({ message: "Position must be a non-negative whole number." });
      }
      if (key === "is_active" && typeof value !== "boolean") {
        return res.status(400).json({ message: "Active state must be true or false." });
      }
    }

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: current, error: findErr } = await client
        .from("ats_master_data")
        .select("id, list_key")
        .eq("id", req.params.id)
        .maybeSingle();
      throwIfDataError(findErr, "Failed to find master data value.");
      if (!current) return res.status(404).json({ message: "Master data value not found." });

      const labelEntry = entries.find(([key]) => key === "label");
      if (labelEntry) {
        const { data: siblings } = await client
          .from("ats_master_data")
          .select("id, label")
          .eq("list_key", current.list_key);
        const dup = (siblings ?? []).some(
          (r) => r.id !== req.params.id && r.label.toLowerCase() === labelEntry[1].trim().toLowerCase(),
        );
        if (dup) {
          return res.status(409).json({ message: "Another option in this list already uses that label." });
        }
      }
      const patch = Object.fromEntries(entries.map(([key, value]) => [key, key === "label" ? value.trim() : value]));
      const { error: updErr } = await client
        .from("ats_master_data")
        .update(patch)
        .eq("id", req.params.id);
      throwIfDataError(updErr, "Failed to update master data value.");
      return res.status(204).end();
    }

    const labelEntry = entries.find(([key]) => key === "label");
    if (labelEntry) {
      const [current] = await pool.execute("SELECT list_key FROM ats_master_data WHERE id = ? LIMIT 1", [req.params.id]);
      if (current.length === 0) return res.status(404).json({ message: "Master data value not found." });
      const [duplicates] = await pool.execute(
        "SELECT id FROM ats_master_data WHERE list_key = ? AND LOWER(label) = LOWER(?) AND id <> ? LIMIT 1",
        [current[0].list_key, labelEntry[1].trim(), req.params.id],
      );
      if (duplicates.length > 0) {
        return res.status(409).json({ message: "Another option in this list already uses that label." });
      }
    }
    const assignments = entries.map(([key]) => `\`${key}\` = ?`).join(", ");
    const values = entries.map(([key, value]) => key === "label" ? value.trim() : value);
    const [result] = await pool.execute(`UPDATE ats_master_data SET ${assignments} WHERE id = ?`, [...values, req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Master data value not found." });
    return res.status(204).end();
  });

  return router;
}
