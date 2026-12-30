import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { isPgForeignKeyViolation } from "../db/pg-adapter.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";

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

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      let builder = client
        .from("ats_records")
        .select("id, module, name, detail, email, status, owner, updated_at")
        .eq("module", moduleName)
        .order("updated_at", { ascending: false })
        .limit(500);
      if (search) {
        const pattern = `%${search.slice(0, 100)}%`;
        builder = builder.or(`name.ilike.${pattern},detail.ilike.${pattern},email.ilike.${pattern},status.ilike.${pattern}`);
      }
      const { data: recordRows, error } = await builder;
      if (error) {
        const err = new Error(error.message || "Failed to load ATS records.");
        err.code = error.code;
        throw err;
      }
      const companyIds = (recordRows ?? []).filter((r) => r.module === "Clients & Vendors").map((r) => r.id);
      const entityTypeById = new Map();
      if (companyIds.length > 0) {
        const { data: companyRows } = await client
          .from("ats_companies")
          .select("record_id, entity_type")
          .in("record_id", companyIds);
        for (const row of companyRows ?? []) {
          entityTypeById.set(row.record_id, row.entity_type);
        }
      }
      const mapped = (recordRows ?? []).map((row) => recordFromRow({
        id: row.id,
        module: row.module,
        name: row.name,
        detail: row.detail,
        email: row.email,
        status: row.status,
        owner: row.owner,
        updated: row.updated_at,
        entity_type: entityTypeById.get(row.id) ?? null,
      }));
      return res.json(mapped);
    }

    const values = [moduleName];
    let query = `${selectRecord} WHERE r.module = ?`;
    if (search) {
      query += " AND (r.name ILIKE ? OR r.detail ILIKE ? OR r.email ILIKE ? OR r.status ILIKE ?)";
      const like = `%${search.slice(0, 100)}%`;
      values.push(like, like, like, like);
    }
    query += " ORDER BY r.updated_at DESC LIMIT 500";

    const [rows] = await pool.execute(query, values);
    return res.json(rows.map(recordFromRow));
  });

  router.get("/:id", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: row, error } = await client
        .from("ats_records")
        .select("id, module, name, detail, email, status, owner, updated_at")
        .eq("id", req.params.id)
        .maybeSingle();
      if (error) {
        const err = new Error(error.message || "Failed to load ATS record.");
        err.code = error.code;
        throw err;
      }
      if (!row) return res.status(404).json({ message: "Record not found." });
      if (row.module === "H1B" && req.session.user.role !== "admin") {
        return res.status(403).json({ message: "H1B case access is restricted to administrators." });
      }
      if (!moduleAllowed(req, row.module, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${row.module}.` });
      let entityType = null;
      if (row.module === "Clients & Vendors") {
        const { data: company } = await client
          .from("ats_companies")
          .select("entity_type")
          .eq("record_id", row.id)
          .maybeSingle();
        entityType = company?.entity_type ?? null;
      }
      return res.json(recordFromRow({
        id: row.id,
        module: row.module,
        name: row.name,
        detail: row.detail,
        email: row.email,
        status: row.status,
        owner: row.owner,
        updated: row.updated_at,
        entity_type: entityType,
      }));
    }

    const [rows] = await pool.execute(`${selectRecord} WHERE r.id = ? LIMIT 1`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Record not found." });
    if (rows[0].module === "H1B" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "H1B case access is restricted to administrators." });
    }
    if (!moduleAllowed(req, rows[0].module, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${rows[0].module}.` });
    return res.json(recordFromRow(rows[0]));
  });

  router.get("/:id/activity", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: record } = await client
        .from("ats_records")
        .select("id, module")
        .eq("id", req.params.id)
        .maybeSingle();
      if (!record) return res.status(404).json({ message: "Record not found." });
      if (record.module === "H1B" && req.session.user.role !== "admin") {
        return res.status(403).json({ message: "H1B case access is restricted to administrators." });
      }
      if (!moduleAllowed(req, record.module, "view")) return res.status(403).json({ message: `Your assigned role does not allow view access to ${record.module}.` });
      const { data: actRows, error } = await client
        .from("ats_record_activity")
        .select("id, action, actor_name, changes, created_at")
        .eq("record_id", req.params.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) {
        const err = new Error(error.message || "Failed to load activity.");
        err.code = error.code;
        throw err;
      }
      return res.json((actRows ?? []).map((row) => activityFromRow({
        id: row.id,
        action: row.action,
        actor: row.actor_name,
        changes: row.changes,
        createdAt: row.created_at,
      })));
    }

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

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: inserted, error } = await client
        .from("ats_records")
        .insert({
          id, module, name: normalizedRecord.name, detail: normalizedRecord.detail,
          email: normalizedRecord.email, status: normalizedRecord.status, owner, created_by: req.session.user.id,
        })
        .select("id, module, name, detail, email, status, owner, updated_at")
        .single();
      if (error) {
        const err = new Error(error.message || "Failed to create record.");
        err.code = error.code;
        throw err;
      }
      await client.from("ats_record_activity").insert({
        id: randomUUID(), record_id: id, module, action: "created",
        actor_id: req.session.user.id, actor_name: owner, changes,
      });
      return res.status(201).json(recordFromRow({
        id: inserted.id, module: inserted.module, name: inserted.name, detail: inserted.detail,
        email: inserted.email, status: inserted.status, owner: inserted.owner, updated: inserted.updated_at, entity_type: null,
      }));
    }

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

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing, error: findErr } = await client
        .from("ats_records")
        .select("id, module, name, detail, email, status")
        .eq("id", req.params.id)
        .maybeSingle();
      if (findErr) {
        const err = new Error(findErr.message || "Failed to load record.");
        err.code = findErr.code;
        throw err;
      }
      if (!existing) return res.status(404).json({ message: "Record not found." });
      if (existing.module === "H1B" && req.session.user.role !== "admin") return res.status(403).json({ message: "H1B case access is restricted to administrators." });
      if (!moduleAllowed(req, existing.module, "edit")) return res.status(403).json({ message: `Your assigned role does not allow edit access to ${existing.module}.` });
      if (SPECIALIZED_MODULES.has(existing.module)) return res.status(409).json({ message: "Use the module-specific form to update this record." });

      const values = Object.fromEntries(entries.map(([key, value]) => [
        key, key === "email" ? value.trim() || null : value.trim(),
      ]));
      const changes = {};
      for (const [key, value] of Object.entries(values)) {
        const previous = existing[key] ?? null;
        if (previous !== value) changes[key] = { from: previous, to: value };
      }
      if (Object.keys(changes).length > 0) {
        const patch = Object.fromEntries(Object.keys(changes).map((key) => [key, values[key]]));
        const { error: updErr } = await client.from("ats_records").update(patch).eq("id", req.params.id);
        if (updErr) {
          const err = new Error(updErr.message || "Failed to update record.");
          err.code = updErr.code;
          throw err;
        }
        await client.from("ats_record_activity").insert({
          id: randomUUID(), record_id: req.params.id, module: existing.module, action: "updated",
          actor_id: req.session.user.id, actor_name: req.session.user.name, changes,
        });
      }
      const { data: updated } = await client
        .from("ats_records")
        .select("id, module, name, detail, email, status, owner, updated_at")
        .eq("id", req.params.id)
        .single();
      return res.json(recordFromRow({
        id: updated.id, module: updated.module, name: updated.name, detail: updated.detail,
        email: updated.email, status: updated.status, owner: updated.owner, updated: updated.updated_at, entity_type: null,
      }));
    }

    const changed = await withTransaction(pool, async (connection) => {
      const [existing] = await connection.execute(
        "SELECT id, module, name, detail, email, status FROM ats_records WHERE id = ? LIMIT 1 FOR UPDATE",
        [req.params.id],
      );
      if (existing.length === 0) return null;
      if (existing[0].module === "H1B" && req.session.user.role !== "admin") return { forbidden: "H1B case access is restricted to administrators." };
      if (!moduleAllowed(req, existing[0].module, "edit")) return { forbidden: `Your assigned role does not allow edit access to ${existing[0].module}.` };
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
    if (changed.forbidden) return res.status(403).json({ message: typeof changed.forbidden === "string" ? changed.forbidden : "Access denied." });
    if (changed.specialized) return res.status(409).json({ message: "Use the module-specific form to update this record." });

    const [rows] = await pool.execute(`${selectRecord} WHERE r.id = ? LIMIT 1`, [req.params.id]);
    return res.json(recordFromRow(rows[0]));
  });

  router.delete("/:id", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing, error: findErr } = await client
        .from("ats_records")
        .select("id, module")
        .eq("id", req.params.id)
        .maybeSingle();
      if (findErr) {
        const err = new Error(findErr.message || "Failed to load record.");
        err.code = findErr.code;
        throw err;
      }
      if (!existing) return res.status(404).json({ message: "Record not found." });
      const moduleName = existing.module;
      if (moduleName === "H1B" && req.session.user.role !== "admin") {
        return res.status(403).json({ message: "H1B case access is restricted to administrators." });
      }
      if (!moduleAllowed(req, moduleName, "delete")) {
        return res.status(403).json({ message: `Your assigned role does not allow delete access to ${moduleName}.` });
      }

      const id = req.params.id;
      const checks = [];
      if (moduleName === "Candidates") {
        checks.push(["submissions", client.from("ats_submissions").select("record_id").eq("candidate_id", id).limit(1)]);
        checks.push(["placements", client.from("ats_placements").select("record_id").eq("candidate_id", id).limit(1)]);
        checks.push(["bench profiles", client.from("ats_bench_profiles").select("record_id").eq("candidate_id", id).limit(1)]);
        checks.push(["H1B cases", client.from("ats_h1b_cases").select("record_id").eq("candidate_id", id).limit(1)]);
        checks.push(["hotlists", client.from("ats_hotlists").select("record_id").contains("candidate_ids", [id]).limit(1)]);
      } else if (moduleName === "Clients & Vendors") {
        checks.push(["requirements", client.from("ats_requirements").select("record_id").or(`client_id.eq.${id},end_client_id.eq.${id},vendor_id.eq.${id}`).limit(1)]);
        checks.push(["placements", client.from("ats_placements").select("record_id").eq("client_id", id).limit(1)]);
        checks.push(["H1B cases", client.from("ats_h1b_cases").select("record_id").eq("client_id", id).limit(1)]);
        checks.push(["child companies", client.from("ats_companies").select("record_id").eq("parent_id", id).limit(1)]);
        checks.push(["candidate vendor links", client.from("ats_candidates").select("record_id").eq("vendor_id", id).limit(1)]);
      } else if (moduleName === "Requirements") {
        checks.push(["submissions", client.from("ats_submissions").select("record_id").eq("requirement_id", id).limit(1)]);
        checks.push(["placements", client.from("ats_placements").select("record_id").eq("requirement_id", id).limit(1)]);
        checks.push(["H1B cases", client.from("ats_h1b_cases").select("record_id").eq("requirement_id", id).limit(1)]);
      } else if (moduleName === "Submissions") {
        checks.push(["interviews", client.from("ats_interviews").select("record_id").eq("submission_id", id).limit(1)]);
        checks.push(["offers", client.from("ats_offers").select("record_id").eq("submission_id", id).limit(1)]);
        checks.push(["placements", client.from("ats_placements").select("record_id").eq("submission_id", id).limit(1)]);
      } else if (moduleName === "Interviews & Offers") {
        checks.push(["placements", client.from("ats_placements").select("record_id").eq("offer_id", id).limit(1)]);
      }

      const referencedBy = [];
      for (const [label, promise] of checks) {
        const { data: hits } = await promise;
        if (hits && hits.length > 0) referencedBy.push(label);
      }
      if (referencedBy.length > 0) {
        return res.status(409).json({
          message: `This record is linked to ${referencedBy.join(", ")}. Remove or reassign those records before deleting it.`,
        });
      }

      const { error: delErr } = await client.from("ats_records").delete().eq("id", id);
      if (delErr) {
        if (delErr.code === "23503") {
          return res.status(409).json({ message: "This record is linked to linked records. Remove or reassign those records before deleting it." });
        }
        const err = new Error(delErr.message || "Failed to delete record.");
        err.code = delErr.code;
        throw err;
      }
      await client.from("ats_record_activity").delete().eq("record_id", id);
      return res.status(204).end();
    }

    const result = await withTransaction(pool, async (connection) => {
      const [existing] = await connection.execute("SELECT module FROM ats_records WHERE id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (existing.length === 0) return { missing: true };
      const moduleName = existing[0].module;
      if (moduleName === "H1B" && req.session.user.role !== "admin") return { forbidden: "H1B case access is restricted to administrators." };
      if (!moduleAllowed(req, moduleName, "delete")) return { forbidden: `Your assigned role does not allow delete access to ${moduleName}.` };

      const referenceQueries = {
        Candidates: [
          ["SELECT COUNT(*) AS total FROM ats_submissions WHERE candidate_id = ?", "submissions"],
          ["SELECT COUNT(*) AS total FROM ats_placements WHERE candidate_id = ?", "placements"],
          ["SELECT COUNT(*) AS total FROM ats_bench_profiles WHERE candidate_id = ?", "bench profiles"],
          ["SELECT COUNT(*) AS total FROM ats_h1b_cases WHERE candidate_id = ?", "H1B cases"],
          ["SELECT COUNT(*) AS total FROM ats_hotlists WHERE candidate_ids @> jsonb_build_array(?::text)", "hotlists"],
        ],
        "Clients & Vendors": [
          ["SELECT COUNT(*) AS total FROM ats_requirements WHERE client_id = ? OR end_client_id = ? OR vendor_id = ?", "requirements"],
          ["SELECT COUNT(*) AS total FROM ats_placements WHERE client_id = ?", "placements"],
          ["SELECT COUNT(*) AS total FROM ats_h1b_cases WHERE client_id = ?", "H1B cases"],
          ["SELECT COUNT(*) AS total FROM ats_companies WHERE parent_id = ?", "child companies"],
          ["SELECT COUNT(*) AS total FROM ats_candidates WHERE vendor_id = ?", "candidate vendor links"],
          ["SELECT COUNT(*) AS total FROM ats_candidates a JOIN ats_company_contacts c ON c.id = a.vendor_contact_id WHERE c.company_id = ?", "candidate vendor contacts"],
          ["SELECT COUNT(*) AS total FROM ats_requirements q JOIN ats_company_contacts c ON c.id = q.contact_id WHERE c.company_id = ?", "requirement contacts"],
          ["SELECT COUNT(*) AS total FROM ats_submissions s JOIN ats_company_contacts c ON c.id = s.client_contact_id WHERE c.company_id = ?", "submission contacts"],
        ],
        Requirements: [
          ["SELECT COUNT(*) AS total FROM ats_submissions WHERE requirement_id = ?", "submissions"],
          ["SELECT COUNT(*) AS total FROM ats_placements WHERE requirement_id = ?", "placements"],
          ["SELECT COUNT(*) AS total FROM ats_h1b_cases WHERE requirement_id = ?", "H1B cases"],
        ],
        Submissions: [
          ["SELECT COUNT(*) AS total FROM ats_interviews WHERE submission_id = ?", "interviews"],
          ["SELECT COUNT(*) AS total FROM ats_offers WHERE submission_id = ?", "offers"],
          ["SELECT COUNT(*) AS total FROM ats_placements WHERE submission_id = ?", "placements"],
        ],
        "Interviews & Offers": [
          ["SELECT COUNT(*) AS total FROM ats_placements WHERE offer_id = ?", "placements"],
        ],
      };
      const referencedBy = [];
      for (const [query, label] of referenceQueries[moduleName] ?? []) {
        const params = moduleName === "Clients & Vendors" && query.includes("client_id = ? OR")
          ? [req.params.id, req.params.id, req.params.id]
          : [req.params.id];
        const [rows] = await connection.execute(query, params);
        if (Number(rows[0]?.total ?? 0) > 0) referencedBy.push(label);
      }
      if (referencedBy.length) return { referencedBy };

      try {
        const [deleted] = await connection.execute("DELETE FROM ats_records WHERE id = ?", [req.params.id]);
        if (deleted.affectedRows === 0) return { deleted: false };
        await connection.execute("DELETE FROM ats_record_activity WHERE record_id = ?", [req.params.id]);
        return { deleted: true };
      } catch (error) {
        if (isPgForeignKeyViolation(error)) return { referencedBy: ["linked records"] };
        throw error;
      }
    });
    if (result.missing) return res.status(404).json({ message: "Record not found." });
    if (result.forbidden) return res.status(403).json({ message: result.forbidden });
    if (result.referencedBy) return res.status(409).json({ message: `This record is linked to ${result.referencedBy.join(", ")}. Remove or reassign those records before deleting it.` });
    if (!result.deleted) return res.status(404).json({ message: "Record not found." });
    return res.status(204).end();
  });

  return router;
}
