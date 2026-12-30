import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { isoDate, isoDateTime } from "../lib/date-values.js";
import { applyFieldPermissions, loadFormConfig, normalizeFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { getDefaultFormConfig } from "../db/form-defaults.js";

function throwIfDataError(error, fallback) {
  if (!error) return;
  const err = new Error(error.message || fallback);
  err.code = error.code;
  throw err;
}

async function loadFormConfigAny(pool, moduleName) {
  if (isAmplifyDataApiEnabled()) {
    const client = getAmplifyServiceClient();
    const { data: stored } = await client
      .from("ats_form_configs")
      .select("config, version")
      .eq("module", moduleName)
      .maybeSingle();
    if (!stored) return getDefaultFormConfig(moduleName);
    const raw = typeof stored.config === "string" ? JSON.parse(stored.config) : stored.config;
    return normalizeFormConfig(moduleName, { ...raw, version: stored.version });
  }
  return loadFormConfig(pool, moduleName);
}

async function readBenchAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: b, error } = await client
    .from("ats_bench_profiles")
    .select("record_id, candidate_id, bench_start_date, skills, work_auth, location, availability, marketer_id, status, notes, version, is_draft, updated_by")
    .eq("record_id", id)
    .maybeSingle();
  throwIfDataError(error, "Failed to load bench profile.");
  if (!b) return null;
  const [{ data: r }, { data: c }] = await Promise.all([
    client.from("ats_records").select("id, module, name, detail, status, owner, custom_fields, updated_at").eq("id", id).maybeSingle(),
    b.candidate_id ? client.from("ats_candidates").select("first_name, last_name").eq("record_id", b.candidate_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    id: r?.id ?? b.record_id,
    module: r?.module ?? "Bench",
    name: r?.name ?? "",
    detail: r?.detail ?? "",
    status: b.status,
    owner: r?.owner ?? "",
    custom_fields: parseCustomFields(r?.custom_fields),
    updated: isoDateTime(r?.updated_at),
    candidate_id: b.candidate_id,
    candidate_name: [c?.first_name, c?.last_name].filter(Boolean).join(" "),
    bench_start_date: isoDate(b.bench_start_date),
    skills: b.skills,
    work_auth: b.work_auth,
    location: b.location,
    availability: b.availability,
    marketer_id: b.marketer_id,
    notes: b.notes,
    version: Number(b.version),
    is_draft: Boolean(b.is_draft),
    updated_by: b.updated_by,
  };
}

async function readHotlistAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: h, error } = await client
    .from("ats_hotlists")
    .select("record_id, title, description, criteria, candidate_ids, status, scheduled_at, consent_confirmed, version, updated_by")
    .eq("record_id", id)
    .maybeSingle();
  throwIfDataError(error, "Failed to load hotlist.");
  if (!h) return null;
  const { data: r } = await client
    .from("ats_records")
    .select("id, module, name, detail, owner, custom_fields, updated_at")
    .eq("id", id)
    .maybeSingle();
  const candidateIds = typeof h.candidate_ids === "string" ? JSON.parse(h.candidate_ids) : (h.candidate_ids ?? []);
  return {
    id: r?.id ?? h.record_id,
    module: r?.module ?? "Hotlists",
    name: r?.name ?? h.title,
    detail: r?.detail ?? "",
    custom_fields: parseCustomFields(r?.custom_fields),
    title: h.title,
    description: h.description,
    criteria: h.criteria,
    candidate_ids: candidateIds,
    status: h.status,
    scheduled_at: isoDateTime(h.scheduled_at),
    consent_confirmed: Boolean(h.consent_confirmed),
    version: Number(h.version),
    owner: r?.owner ?? "",
    updated: isoDateTime(r?.updated_at),
    updated_by: h.updated_by,
  };
}

const benchStatuses = ["Available", "Marketing", "Interviewing", "Placed", "Inactive"];
const hotlistStatuses = ["Draft", "Scheduled", "Completed", "Cancelled"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dbDateTime(value) {
  if (typeof value !== "string" || !value) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString().slice(0, 19).replace("T", " ");
}

function formatSkillList(candidates) {
  for (const candidate of candidates) {
    const skills = typeof candidate.skills === "string" ? JSON.parse(candidate.skills) : candidate.skills;
    candidate.skills = Array.isArray(skills)
      ? skills.map((skill) => isObject(skill) ? skill.name : skill).filter(Boolean).join(", ")
      : "";
  }
  return candidates;
}

export function validateBench(data, draft) {
  const errors = {};
  if (!draft && !data.candidate_id) errors.candidate_id = "Choose a saved candidate.";
  if (data.candidate_id != null && data.candidate_id !== ""
    && (typeof data.candidate_id !== "string" || data.candidate_id.length > 36)) {
    errors.candidate_id = "Choose a valid saved candidate.";
  }
  if (!draft && !validDate(data.bench_start_date)) errors.bench_start_date = "Enter a valid bench start date.";
  if (data.bench_start_date && !validDate(data.bench_start_date)) errors.bench_start_date = "Enter a valid bench start date.";
  if (data.status !== undefined && !benchStatuses.includes(data.status)) errors.status = "Choose a valid bench status.";
  for (const [key, max] of [["skills", 5000], ["work_auth", 50], ["location", 200], ["availability", 100], ["marketer_id", 255], ["notes", 20000]]) {
    if (data[key] != null && (typeof data[key] !== "string" || data[key].length > max)) errors[key] = `Must be text no longer than ${max} characters.`;
    else if (typeof data[key] === "string") data[key] = data[key].trim();
  }
  return errors;
}

export function validateHotlist(data, draft, now = new Date()) {
  const errors = {};
  if (!draft && (typeof data.title !== "string" || !data.title.trim())) errors.title = "Enter a campaign title.";
  if (typeof data.title === "string" && data.title.length > 200) errors.title = "Title must be no longer than 200 characters.";
  if (data.description != null && (typeof data.description !== "string" || data.description.length > 10000)) errors.description = "Description must be text no longer than 10,000 characters.";
  if (data.criteria != null && (typeof data.criteria !== "string" || data.criteria.length > 10000)) errors.criteria = "Criteria must be text no longer than 10,000 characters.";
  if (!draft && !Array.isArray(data.candidate_ids)) errors.candidate_ids = "Choose at least one candidate.";
  if (data.candidate_ids !== undefined && (!Array.isArray(data.candidate_ids) || data.candidate_ids.length > 500)) errors.candidate_ids = "Choose up to 500 candidates.";
  if (Array.isArray(data.candidate_ids)) {
    if (new Set(data.candidate_ids).size !== data.candidate_ids.length || data.candidate_ids.some((id) => typeof id !== "string" || !id)) {
      errors.candidate_ids = "Candidate selections must be unique saved candidate IDs.";
    }
    if (!draft && data.candidate_ids.length === 0) errors.candidate_ids = "Choose at least one candidate.";
  }
  if (data.status != null && !hotlistStatuses.includes(data.status)) errors.status = "Choose Draft, Scheduled, Completed, or Cancelled.";
  if (data.consent_confirmed !== undefined && typeof data.consent_confirmed !== "boolean") errors.consent_confirmed = "Choose whether campaign consent is confirmed.";
  if (data.scheduled_at != null && data.scheduled_at !== "") {
    const timestamp = Date.parse(data.scheduled_at);
    if (!Number.isFinite(timestamp)) errors.scheduled_at = "Enter a valid scheduled date and time.";
    else if (data.status === "Scheduled" && timestamp <= now.getTime()) errors.scheduled_at = "Scheduled campaigns must be in the future.";
  }
  if (!draft && data.status === "Scheduled") {
    if (!data.scheduled_at) errors.scheduled_at = "A scheduled date and time is required.";
    if (data.consent_confirmed !== true) errors.consent_confirmed = "Confirm consent before scheduling this campaign.";
  }
  return errors;
}

async function readBench(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.status, r.owner, r.custom_fields, r.updated_at AS updated,
       b.candidate_id, b.bench_start_date, b.skills, b.work_auth, b.location, b.availability,
       b.marketer_id, b.status AS bench_status, b.notes, b.version, b.is_draft, b.updated_by,
       c.first_name, c.last_name
     FROM ats_bench_profiles b JOIN ats_records r ON r.id = b.record_id
     LEFT JOIN ats_candidates c ON c.record_id = b.candidate_id WHERE b.record_id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const item = rows[0];
  item.candidate_name = [item.first_name, item.last_name].filter(Boolean).join(" ");
  item.status = item.bench_status;
  item.bench_start_date = isoDate(item.bench_start_date);
  item.updated = isoDateTime(item.updated);
  item.version = Number(item.version);
  item.custom_fields = parseCustomFields(item.custom_fields);
  delete item.first_name;
  delete item.last_name;
  delete item.bench_status;
  return item;
}

async function readHotlist(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.custom_fields, h.title, h.description, h.criteria,
       h.candidate_ids, h.status, h.scheduled_at, h.consent_confirmed, h.version,
       r.owner, r.updated_at AS updated, h.updated_by
     FROM ats_hotlists h JOIN ats_records r ON r.id = h.record_id WHERE h.record_id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const item = rows[0];
  item.candidate_ids = typeof item.candidate_ids === "string" ? JSON.parse(item.candidate_ids) : item.candidate_ids;
  item.scheduled_at = isoDateTime(item.scheduled_at);
  item.updated = isoDateTime(item.updated);
  item.consent_confirmed = Boolean(item.consent_confirmed);
  item.version = Number(item.version);
  item.custom_fields = parseCustomFields(item.custom_fields);
  return item;
}

export function createBenchRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Bench"));
  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: candRows, error } = await client
        .from("ats_candidates")
        .select("record_id, first_name, last_name, work_auth, city, state, availability, primary_skills")
        .eq("is_draft", false)
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true })
        .limit(1000);
      throwIfDataError(error, "Failed to load candidate lookups.");
      const candidates = formatSkillList((candRows ?? []).map((c) => ({
        id: c.record_id,
        name: [c.first_name, c.last_name].filter(Boolean).join(" "),
        work_auth: c.work_auth,
        city: c.city,
        state: c.state,
        availability: c.availability,
        skills: c.primary_skills,
      })));
      let users = [];
      try {
        const { createServerAdmin } = await import("@aws-amplifygen3/auth-js/server");
        const admin = createServerAdmin({ baseUrl: `${process.env.AMPLIFY_BACKEND_URL.trim().replace(/\/+$/, "")}/auth` });
        const listed = await admin.listUsers({ limit: 1000, offset: 0 });
        users = (listed.data?.users ?? []).map((u) => ({ id: u.id, name: u.name ?? u.email ?? "User" }));
      } catch {
        users = [];
      }
      return res.json({ candidates, users });
    }
    const [candidates] = await pool.execute(
      `SELECT c.record_id AS id, CONCAT_WS(' ', c.first_name, c.last_name) AS name,
       c.work_auth, c.city, c.state, c.availability, c.primary_skills::text AS skills
       FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id
       WHERE c.is_draft = FALSE ORDER BY c.last_name, c.first_name LIMIT 1000`,
    );
    const [users] = await pool.execute("SELECT id, name FROM `user` ORDER BY name LIMIT 1000");
    return res.json({ candidates: formatSkillList(candidates), users });
  });
  router.get("/:id", async (req, res) => {
    const record = isAmplifyDataApiEnabled() ? await readBenchAmplify(req.params.id) : await readBench(pool, req.params.id);
    return record ? res.json(record) : res.status(404).json({ message: "Bench profile not found." });
  });
  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Available";
    const formConfig = await loadFormConfigAny(pool, "Bench");
    const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, userRole: req.session.user.role });
    Object.assign(data, permitted.data);
    const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: req.session.user.role, draft });
    const errors = { ...validateBench(data, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const id = randomUUID();
    const user = req.session.user;

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const candidateRes = data.candidate_id
        ? await client.from("ats_records").select("id, name").eq("id", data.candidate_id).maybeSingle()
        : { data: null };
      if ((data.candidate_id || !draft) && !candidateRes.data) {
        return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: { candidate_id: "Choose a saved candidate." } });
      }
      const candidateName = candidateRes.data?.name ?? "Draft bench profile";
      const status = draft ? "Draft" : data.status;
      const { error: recErr } = await client.from("ats_records").insert({
        id, module: "Bench", name: candidateName, detail: data.skills ?? "", status,
        owner: user.name, created_by: user.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(recErr, "Failed to create bench record.");
      const { error: benchErr } = await client.from("ats_bench_profiles").insert({
        record_id: id, candidate_id: data.candidate_id || null,
        bench_start_date: data.bench_start_date || new Date().toISOString().slice(0, 10),
        skills: data.skills || null, work_auth: data.work_auth || null,
        location: data.location || null, availability: data.availability || null,
        marketer_id: data.marketer_id || null, status: draft ? "Available" : data.status,
        notes: data.notes || null, version: 1, is_draft: draft, updated_by: user.id,
      });
      throwIfDataError(benchErr, "Failed to create bench profile.");
      await client.from("ats_record_activity").insert({
        id: randomUUID(), record_id: id, module: "Bench", action: "created",
        actor_id: user.id, actor_name: user.name,
        changes: { candidate_id: { from: null, to: data.candidate_id ?? null }, status: { from: null, to: status } },
      });
      return res.status(201).json(await readBenchAmplify(id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [candidates] = data.candidate_id ? await connection.execute(
        "SELECT c.record_id, r.name FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id WHERE c.record_id = ? AND c.is_draft = FALSE LIMIT 1",
        [data.candidate_id],
      ) : [[], []];
      if (data.candidate_id && !candidates.length) return { referenceError: { candidate_id: "Choose a saved candidate." } };
      if (!draft && !data.candidate_id) return { referenceError: { candidate_id: "Choose a saved candidate." } };
      if (data.marketer_id) {
        const [users] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.marketer_id]);
        if (!users.length) return { referenceError: { marketer_id: "Choose an existing workspace user." } };
      }
      const candidateName = candidates[0]?.name ?? "Draft bench profile";
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, 'Bench', ?, ?, ?, ?, ?)",
        [id, candidateName, data.skills ?? "", draft ? "Draft" : data.status, user.name, user.id],
      );
      await connection.execute(
        `INSERT INTO ats_bench_profiles
         (record_id, candidate_id, bench_start_date, skills, work_auth, location, availability, marketer_id, status, notes, version, is_draft, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [id, data.candidate_id || null, data.bench_start_date || new Date().toISOString().slice(0, 10),
          data.skills || null, data.work_auth || null, data.location || null, data.availability || null,
          data.marketer_id || null, draft ? "Available" : data.status, data.notes || null, draft, user.id],
      );
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: "Bench", action: "created", actorId: user.id, actorName: user.name,
        changes: { candidate_id: { from: null, to: data.candidate_id ?? null }, status: { from: null, to: draft ? "Draft" : data.status } },
      });
      return { created: true };
    });
    if (result.referenceError) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceError });
    return res.status(201).json(await readBench(pool, id));
  });
  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Available";
    const errors = validateBench(data, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const formConfig = await loadFormConfigAny(pool, "Bench");

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client
        .from("ats_bench_profiles")
        .select("version, status, candidate_id")
        .eq("record_id", req.params.id)
        .maybeSingle();
      if (!existing) return res.status(404).json({ message: "Bench profile not found." });
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(existing.version)) {
        return res.status(409).json({ message: "This bench profile changed since it was opened. Reload it before saving." });
      }
      const { data: recRow } = await client.from("ats_records").select("custom_fields").eq("id", req.params.id).maybeSingle();
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: existing, previousCustomFields: parseCustomFields(recRow?.custom_fields), userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const candidateRes = data.candidate_id
        ? await client.from("ats_records").select("id, name").eq("id", data.candidate_id).maybeSingle()
        : { data: null };
      if ((data.candidate_id || !draft) && !candidateRes.data) {
        return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: { candidate_id: "Choose a saved candidate." } });
      }
      const { error: updErr } = await client.from("ats_bench_profiles").update({
        candidate_id: data.candidate_id || null,
        bench_start_date: data.bench_start_date || new Date().toISOString().slice(0, 10),
        skills: data.skills || null, work_auth: data.work_auth || null,
        location: data.location || null, availability: data.availability || null,
        marketer_id: data.marketer_id || null, status: draft ? "Available" : data.status,
        notes: data.notes || null, version: Number(existing.version) + 1, is_draft: draft, updated_by: user.id,
      }).eq("record_id", req.params.id);
      throwIfDataError(updErr, "Failed to update bench profile.");
      await client.from("ats_records").update({
        name: candidateRes.data?.name ?? "Draft bench profile",
        detail: data.skills ?? "",
        status: draft ? "Draft" : data.status,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      await client.from("ats_record_activity").insert({
        id: randomUUID(), record_id: req.params.id, module: "Bench", action: "updated",
        actor_id: user.id, actor_name: user.name,
        changes: { candidate_id: { from: existing.candidate_id, to: data.candidate_id ?? null }, status: { from: existing.status, to: data.status } },
      });
      return res.json(await readBenchAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT b.version, b.status, b.candidate_id, r.custom_fields FROM ats_bench_profiles b JOIN ats_records r ON r.id = b.record_id WHERE b.record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(rows[0].version)) return { conflict: true };
      const previousCustom = parseCustomFields(rows[0].custom_fields);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: rows[0], previousCustomFields: previousCustom, userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return { referenceError: dynamicCheck.errors };
      const [candidates] = data.candidate_id ? await connection.execute(
        "SELECT c.record_id, r.name FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id WHERE c.record_id = ? AND c.is_draft = FALSE LIMIT 1",
        [data.candidate_id],
      ) : [[], []];
      if (data.candidate_id && !candidates.length) return { referenceError: { candidate_id: "Choose a saved candidate." } };
      if (!draft && !data.candidate_id) return { referenceError: { candidate_id: "Choose a saved candidate." } };
      if (data.marketer_id) {
        const [users] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.marketer_id]);
        if (!users.length) return { referenceError: { marketer_id: "Choose an existing workspace user." } };
      }
      await connection.execute(
        `UPDATE ats_bench_profiles SET candidate_id = ?, bench_start_date = ?, skills = ?, work_auth = ?, location = ?,
         availability = ?, marketer_id = ?, status = ?, notes = ?, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [data.candidate_id || null, data.bench_start_date || new Date().toISOString().slice(0, 10),
          data.skills || null, data.work_auth || null, data.location || null, data.availability || null,
          data.marketer_id || null, draft ? "Available" : data.status, data.notes || null, draft, user.id, req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [candidates[0]?.name ?? "Draft bench profile", data.skills ?? "", draft ? "Draft" : data.status, req.params.id],
      );
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: "Bench", action: "updated", actorId: user.id, actorName: user.name,
        changes: { candidate_id: { from: rows[0].candidate_id, to: data.candidate_id ?? null }, status: { from: rows[0].status, to: data.status } },
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Bench profile not found." });
    if (result.conflict) return res.status(409).json({ message: "This bench profile changed since it was opened. Reload it before saving." });
    if (result.referenceError) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceError });
    return res.json(await readBench(pool, req.params.id));
  });
  return router;
}

export function createHotlistsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Hotlists"));
  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: candRows, error } = await client
        .from("ats_candidates")
        .select("record_id, first_name, last_name, primary_skills, work_auth, city, state, consent_given, do_not_contact")
        .eq("is_draft", false)
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true })
        .limit(1000);
      throwIfDataError(error, "Failed to load hotlist candidate lookups.");
      const candidates = formatSkillList((candRows ?? []).map((c) => ({
        id: c.record_id,
        name: [c.first_name, c.last_name].filter(Boolean).join(" "),
        skills: c.primary_skills,
        work_auth: c.work_auth,
        city: c.city,
        state: c.state,
        consent_given: Boolean(c.consent_given),
        do_not_contact: Boolean(c.do_not_contact),
      })));
      return res.json({ candidates });
    }
    const [candidates] = await pool.execute(
      `SELECT c.record_id AS id, CONCAT_WS(' ', c.first_name, c.last_name) AS name,
       c.primary_skills::text AS skills, c.work_auth, c.city, c.state,
       c.consent_given, c.do_not_contact FROM ats_candidates c
       WHERE c.is_draft = FALSE
       ORDER BY c.last_name, c.first_name LIMIT 1000`,
    );
    return res.json({ candidates: formatSkillList(candidates) });
  });
  router.get("/:id", async (req, res) => {
    const record = isAmplifyDataApiEnabled() ? await readHotlistAmplify(req.params.id) : await readHotlist(pool, req.params.id);
    return record ? res.json(record) : res.status(404).json({ message: "Hotlist not found." });
  });
  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Draft";
    const formConfig = await loadFormConfigAny(pool, "Hotlists");
    const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, userRole: req.session.user.role });
    Object.assign(data, permitted.data);
    const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: req.session.user.role, draft });
    const errors = { ...validateHotlist(data, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const id = randomUUID();
    const user = req.session.user;

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const candidateIds = Array.isArray(data.candidate_ids) ? data.candidate_ids : [];
      const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "Draft hotlist";
      const status = draft ? "Draft" : data.status;
      const detail = `${candidateIds.length} consultant${candidateIds.length === 1 ? "" : "s"}`;
      const { error: recErr } = await client.from("ats_records").insert({
        id, module: "Hotlists", name: title, detail, status, owner: user.name, created_by: user.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(recErr, "Failed to create hotlist record.");
      const { error: hotErr } = await client.from("ats_hotlists").insert({
        record_id: id, title, description: data.description || null, criteria: data.criteria || null,
        candidate_ids: candidateIds, status,
        scheduled_at: data.scheduled_at ? new Date(data.scheduled_at).toISOString() : null,
        consent_confirmed: data.consent_confirmed === true, version: 1, updated_by: user.id,
      });
      throwIfDataError(hotErr, "Failed to create hotlist.");
      await client.from("ats_record_activity").insert({
        id: randomUUID(), record_id: id, module: "Hotlists", action: "created",
        actor_id: user.id, actor_name: user.name,
        changes: { status: { from: null, to: status }, candidate_ids: { from: null, to: candidateIds } },
      });
      return res.status(201).json(await readHotlistAmplify(id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const candidateIds = Array.isArray(data.candidate_ids) ? data.candidate_ids : [];
      const campaignOptInOnly = data.status === "Scheduled";
      const [candidates] = candidateIds.length ? await connection.execute(
        `SELECT record_id, CONCAT_WS(' ', first_name, last_name) AS name FROM ats_candidates
         WHERE record_id IN (${candidateIds.map(() => "?").join(",")}) AND is_draft = FALSE
         ${campaignOptInOnly ? "AND consent_given = TRUE AND do_not_contact = FALSE" : ""}`,
        candidateIds,
      ) : [[], []];
      if (candidates.length !== candidateIds.length) return { referenceError: { candidate_ids: "One or more selected candidates are unavailable." } };
      const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "Draft hotlist";
      const status = draft ? "Draft" : data.status;
      const detail = `${candidateIds.length} consultant${candidateIds.length === 1 ? "" : "s"}`;
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, 'Hotlists', ?, ?, ?, ?, ?)",
        [id, title, detail, status, user.name, user.id],
      );
      await connection.execute(
        `INSERT INTO ats_hotlists (record_id, title, description, criteria, candidate_ids, status, scheduled_at, consent_confirmed, version, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [id, title, data.description || null, data.criteria || null, JSON.stringify(candidateIds), status,
          dbDateTime(data.scheduled_at), data.consent_confirmed === true, user.id],
      );
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: "Hotlists", action: "created", actorId: user.id, actorName: user.name,
        changes: { status: { from: null, to: status }, candidate_ids: { from: null, to: candidateIds } },
      });
      return { created: true };
    });
    if (result.referenceError) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceError });
    return res.status(201).json(await readHotlist(pool, id));
  });
  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Draft";
    const errors = validateHotlist(data, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const formConfig = await loadFormConfigAny(pool, "Hotlists");

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client
        .from("ats_hotlists")
        .select("version, status, candidate_ids")
        .eq("record_id", req.params.id)
        .maybeSingle();
      if (!existing) return res.status(404).json({ message: "Hotlist not found." });
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(existing.version)) {
        return res.status(409).json({ message: "This hotlist changed since it was opened. Reload it before saving." });
      }
      const { data: recRow } = await client.from("ats_records").select("custom_fields").eq("id", req.params.id).maybeSingle();
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: existing, previousCustomFields: parseCustomFields(recRow?.custom_fields), userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const candidateIds = Array.isArray(data.candidate_ids) ? data.candidate_ids : [];
      const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "Draft hotlist";
      const status = draft ? "Draft" : data.status;
      const { error: updErr } = await client.from("ats_hotlists").update({
        title, description: data.description || null, criteria: data.criteria || null,
        candidate_ids: candidateIds, status,
        scheduled_at: data.scheduled_at ? new Date(data.scheduled_at).toISOString() : null,
        consent_confirmed: data.consent_confirmed === true,
        version: Number(existing.version) + 1, updated_by: user.id,
      }).eq("record_id", req.params.id);
      throwIfDataError(updErr, "Failed to update hotlist.");
      await client.from("ats_records").update({
        name: title, detail: `${candidateIds.length} consultant${candidateIds.length === 1 ? "" : "s"}`, status,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      const prevIds = typeof existing.candidate_ids === "string" ? JSON.parse(existing.candidate_ids) : (existing.candidate_ids ?? []);
      await client.from("ats_record_activity").insert({
        id: randomUUID(), record_id: req.params.id, module: "Hotlists", action: "updated",
        actor_id: user.id, actor_name: user.name,
        changes: { status: { from: existing.status, to: status }, candidate_ids: { from: prevIds, to: candidateIds } },
      });
      return res.json(await readHotlistAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT h.version, h.status, h.candidate_ids, r.custom_fields FROM ats_hotlists h JOIN ats_records r ON r.id = h.record_id WHERE h.record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(rows[0].version)) return { conflict: true };
      const previousCustom = parseCustomFields(rows[0].custom_fields);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: rows[0], previousCustomFields: previousCustom, userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return { referenceError: dynamicCheck.errors };
      const candidateIds = Array.isArray(data.candidate_ids) ? data.candidate_ids : [];
      const campaignOptInOnly = data.status === "Scheduled";
      const [candidates] = candidateIds.length ? await connection.execute(
        `SELECT record_id FROM ats_candidates WHERE record_id IN (${candidateIds.map(() => "?").join(",")})
         AND is_draft = FALSE ${campaignOptInOnly ? "AND consent_given = TRUE AND do_not_contact = FALSE" : ""}`,
        candidateIds,
      ) : [[], []];
      if (candidates.length !== candidateIds.length) return { referenceError: { candidate_ids: "One or more selected candidates are unavailable." } };
      const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "Draft hotlist";
      const status = draft ? "Draft" : data.status;
      await connection.execute(
        `UPDATE ats_hotlists SET title = ?, description = ?, criteria = ?, candidate_ids = ?, status = ?,
         scheduled_at = ?, consent_confirmed = ?, version = version + 1, updated_by = ? WHERE record_id = ?`,
        [title, data.description || null, data.criteria || null, JSON.stringify(candidateIds), status,
          dbDateTime(data.scheduled_at), data.consent_confirmed === true, user.id, req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [title, `${candidateIds.length} consultant${candidateIds.length === 1 ? "" : "s"}`, status, req.params.id],
      );
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      const previousCandidateIds = typeof rows[0].candidate_ids === "string" ? JSON.parse(rows[0].candidate_ids) : rows[0].candidate_ids ?? [];
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: "Hotlists", action: "updated", actorId: user.id, actorName: user.name,
        changes: { status: { from: rows[0].status, to: status }, candidate_ids: { from: previousCandidateIds, to: candidateIds } },
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Hotlist not found." });
    if (result.conflict) return res.status(409).json({ message: "This hotlist changed since it was opened. Reload it before saving." });
    if (result.referenceError) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceError });
    return res.json(await readHotlist(pool, req.params.id));
  });
  return router;
}
