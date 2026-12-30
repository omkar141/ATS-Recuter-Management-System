import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, loadFormConfigAny, logActivityAmplify, throwIfDataError } from "../lib/amplify-crud.js";

async function readSubmissionAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: s, error } = await client.from("ats_submissions").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load submission.");
  if (!s) return null;
  const [parent, candRec, reqRec] = await Promise.all([
    fetchParentRecordAmplify(id),
    s.candidate_id ? client.from("ats_records").select("name").eq("id", s.candidate_id).maybeSingle() : Promise.resolve({ data: null }),
    s.requirement_id ? client.from("ats_records").select("name").eq("id", s.requirement_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return toRecord({
    ...s,
    id: parent?.id ?? id,
    name: parent?.name ?? "",
    detail: parent?.detail ?? "",
    status: parent?.status ?? s.stage ?? "Draft",
    owner: parent?.owner ?? "",
    custom_fields: parent?.custom_fields ?? {},
    updated: parent?.updated_at ?? s.updated_at,
    candidate_name: candRec?.data?.name ?? null,
    requirement_name: reqRec?.data?.name ?? null,
  });
}

const jsonFields = new Set(["interview_slots", "resume_file", "skill_matrix", "attachments", "rtr_file"]);
const textLimits = {
  work_auth: 50, location: 200, relocation: 32, availability: 100, engagement_type: 16,
  rtr_status: 16, submit_mode: 32, stage: 32, reason_code: 100,
};
const stages = ["Draft", "Pending Approval", "Approved", "Submitted", "Interviewing", "Rejected", "Withdrawn", "Placed"];
const engagementTypes = ["W2", "C2C", "C2H", "FTE"];
const modes = ["Email", "VMS", "Portal"];
const rtrStatuses = ["Pending", "Sent", "Signed"];
const fields = [
  "candidate_id", "requirement_id", "work_auth", "location", "relocation", "total_exp", "availability",
  "interview_slots", "engagement_type", "bill_rate", "pay_rate", "burden", "vendor_fee", "resume_file",
  "skill_matrix", "cover_note", "attachments", "rtr_status", "rtr_at", "rtr_file", "consent_given",
  "tech_rating", "comm_rating", "screening_notes", "client_contact_id", "submit_mode", "submitted_at",
  "stage", "approved_by", "reason_code", "next_follow_up",
];
const numericFields = new Set(["total_exp", "bill_rate", "pay_rate", "burden", "vendor_fee", "tech_rating", "comm_rating"]);
const dateFields = new Set(["rtr_at", "submitted_at", "next_follow_up"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFileReference(value) {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string";
}

export function validateSubmission(data, draft) {
  const errors = {};
  for (const [key, maximum] of Object.entries(textLimits)) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") {
      data[key] = value.trim();
    }
  }
  if (!draft) {
    for (const key of ["candidate_id", "requirement_id", "engagement_type", "pay_rate", "resume_file", "client_contact_id", "stage"]) {
      const value = data[key];
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        errors[key] = "This field is required.";
      }
    }
  }
  if (data.stage !== undefined && data.stage !== null && !stages.includes(data.stage)) errors.stage = "Choose a valid submission stage.";
  if (data.engagement_type && !engagementTypes.includes(data.engagement_type)) errors.engagement_type = "Choose a valid engagement type.";
  if (data.submit_mode && !modes.includes(data.submit_mode)) errors.submit_mode = "Choose a valid submission method.";
  if (data.rtr_status && !rtrStatuses.includes(data.rtr_status)) errors.rtr_status = "Choose a valid right-to-represent status.";
  if (data.consent_given !== undefined && data.consent_given !== null && typeof data.consent_given !== "boolean") {
    errors.consent_given = "Choose yes or no.";
  }
  for (const key of numericFields) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    const isRating = key === "tech_rating" || key === "comm_rating";
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (isRating && (!Number.isInteger(value) || value > 5))) {
      errors[key] = isRating ? "Rating must be a whole number from 0 to 5." : "Enter a valid non-negative number.";
    }
  }
  if (data.total_exp != null && data.total_exp > 999.9) errors.total_exp = "Experience value is too large.";
  for (const key of ["bill_rate", "pay_rate", "burden", "vendor_fee"]) {
    if (data[key] != null && data[key] > 99_999_999.99) errors[key] = "Rate value is too large.";
  }
  for (const key of dateFields) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "string" || Number.isNaN(new Date(value).getTime())) errors[key] = "Enter a valid date and time.";
  }
  if (data.cover_note !== undefined && data.cover_note !== null && (typeof data.cover_note !== "string" || data.cover_note.length > 20000)) {
    errors.cover_note = "Cover note must be no longer than 20,000 characters.";
  }
  if (data.screening_notes !== undefined && data.screening_notes !== null && (typeof data.screening_notes !== "string" || data.screening_notes.length > 20000)) {
    errors.screening_notes = "Screening notes must be no longer than 20,000 characters.";
  }
  for (const key of ["interview_slots", "skill_matrix"]) {
    if (data[key] !== undefined && data[key] !== null && !Array.isArray(data[key])) errors[key] = "Enter a valid list.";
  }
  for (const key of ["resume_file", "rtr_file"]) {
    if (data[key] !== undefined && data[key] !== null && !isFileReference(data[key])) errors[key] = "Choose a valid uploaded file.";
  }
  if (data.attachments !== undefined && data.attachments !== null
    && (!Array.isArray(data.attachments) || data.attachments.length > 20 || data.attachments.some((file) => !isFileReference(file)))) {
    errors.attachments = "Choose up to 20 valid uploaded files.";
  }
  return errors;
}

function dbValue(key, value) {
  if (jsonFields.has(key)) return value === undefined || value === null || value === "" ? null : JSON.stringify(value);
  if (dateFields.has(key) && value) return new Date(value).toISOString().slice(0, 23).replace("T", " ");
  return value === undefined ? null : value;
}

async function validateReferences(connection, data) {
  const errors = {};
  if (data.candidate_id) {
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_candidates WHERE record_id = ? AND is_draft = FALSE LIMIT 1",
      [data.candidate_id],
    );
    if (!rows.length) errors.candidate_id = "Choose a saved candidate.";
  }
  if (data.requirement_id) {
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_requirements WHERE record_id = ? AND is_draft = FALSE AND status = 'Active' LIMIT 1",
      [data.requirement_id],
    );
    if (!rows.length) errors.requirement_id = "Choose an active saved requirement.";
  }
  if (data.client_contact_id && !data.requirement_id) {
    errors.client_contact_id = "Select a requirement before choosing a client contact.";
  } else if (data.client_contact_id) {
    const [rows] = await connection.execute(
      `SELECT c.id FROM ats_company_contacts c
       JOIN ats_requirements q ON q.client_id = c.company_id
       WHERE c.id = ? AND q.record_id = ? LIMIT 1`,
      [data.client_contact_id, data.requirement_id],
    );
    if (!rows.length) errors.client_contact_id = "Choose a contact belonging to the requirement's client.";
  }
  const fileGroups = [
    ["resume_file", [data.resume_file]],
    ["rtr_file", [data.rtr_file]],
    ["attachments", Array.isArray(data.attachments) ? data.attachments : []],
  ];
  const fileIds = fileGroups.flatMap(([, files]) => files)
    .filter(isFileReference).map((file) => file.id);
  if (fileIds.length) {
    const [rows] = await connection.execute(
      `SELECT id FROM ats_uploads WHERE id IN (${fileIds.map(() => "?").join(",")})`,
      fileIds,
    );
    const availableIds = new Set(rows.map((row) => row.id));
    for (const [field, files] of fileGroups) {
      if (files.some((file) => isFileReference(file) && !availableIds.has(file.id))) {
        errors[field] = "One or more attached files are no longer available.";
      }
    }
  }
  return errors;
}

function toRecord(row) {
  for (const key of jsonFields) {
    if (typeof row[key] === "string") row[key] = JSON.parse(row[key]);
  }
  row.margin = row.bill_rate == null || row.pay_rate == null ? null : Number(row.bill_rate) - Number(row.pay_rate);
  row.bill_rate = row.bill_rate == null ? null : Number(row.bill_rate);
  row.pay_rate = row.pay_rate == null ? null : Number(row.pay_rate);
  row.version = Number(row.version);
  row.is_draft = Boolean(row.is_draft);
  row.custom_fields = parseCustomFields(row.custom_fields);
  if (row.candidate_name || row.requirement_name) {
    row.name = `${row.candidate_name ?? "Draft candidate"} — ${row.requirement_name ?? "Draft requirement"}`;
  }
  return row;
}

export function createSubmissionsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Submissions"));

  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: cands }, { data: reqs }, { data: recs }, { data: contacts }] = await Promise.all([
        client.from("ats_candidates").select("record_id, work_auth, city, state, relocation, total_exp, availability, resume_file").eq("is_draft", false).limit(1000),
        client.from("ats_requirements").select("record_id, client_id").eq("is_draft", false).limit(1000),
        client.from("ats_records").select("id, name, module").in("module", ["Candidates", "Requirements"]).order("name", { ascending: true }).limit(2000),
        client.from("ats_company_contacts").select("id, company_id, name, email").order("name", { ascending: true }).limit(2000),
      ]);
      const nameById = new Map((recs ?? []).map((r) => [r.id, r.name]));
      const candidates = (cands ?? []).map((c) => ({
        id: c.record_id, name: nameById.get(c.record_id) ?? "",
        work_auth: c.work_auth, city: c.city, state: c.state, relocation: c.relocation,
        total_exp: c.total_exp, availability: c.availability, resume_file: c.resume_file,
      }));
      const requirements = (reqs ?? []).map((q) => ({ id: q.record_id, name: nameById.get(q.record_id) ?? "", client_id: q.client_id }));
      return res.json({ candidates, requirements, contacts: contacts ?? [] });
    }
    const [candidates] = await pool.execute(
      `SELECT c.record_id AS id, r.name, c.work_auth, c.city, c.state, c.relocation, c.total_exp, c.availability, c.resume_file
       FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id
       WHERE c.is_draft = FALSE ORDER BY r.name LIMIT 1000`,
    );
    const [requirements] = await pool.execute(
      `SELECT q.record_id AS id, r.name, q.client_id FROM ats_requirements q JOIN ats_records r ON r.id = q.record_id
       WHERE q.is_draft = FALSE AND q.status = 'Active' ORDER BY r.name LIMIT 1000`,
    );
    const [contacts] = await pool.execute(
      `SELECT c.id, c.company_id, c.name, c.email FROM ats_company_contacts c
       WHERE c.company_id IN (SELECT client_id FROM ats_requirements WHERE is_draft = FALSE AND status = 'Active' AND client_id IS NOT NULL)
       ORDER BY c.name LIMIT 2000`,
    );
    return res.json({ candidates, requirements, contacts });
  });

  router.get("/:id", async (req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const record = await readSubmissionAmplify(req.params.id);
      return record ? res.json(record) : res.status(404).json({ message: "Submission not found." });
    }
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.custom_fields, r.updated_at AS updated, s.*,
       candidate.name AS candidate_name, requirement.name AS requirement_name
       FROM ats_records r JOIN ats_submissions s ON s.record_id = r.id
       LEFT JOIN ats_records candidate ON candidate.id = s.candidate_id
       LEFT JOIN ats_records requirement ON requirement.id = s.requirement_id
       WHERE r.id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!rows.length) return res.status(404).json({ message: "Submission not found." });
    return res.json(toRecord(rows[0]));
  });

  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.stage ??= "Draft";
    data.rtr_status ??= "Pending";
    if (data.stage === "Approved" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "Only an administrator can approve a submission." });
    }
    data.approved_by = data.stage === "Approved" ? req.session.user.id : null;
    if (data.stage === "Submitted") data.submitted_at = new Date().toISOString();
    const formConfig = await loadFormConfigAny(pool, "Submissions");
    const permitted = applyFieldPermissions({
      config: formConfig,
      data,
      customFields: req.body?.custom_fields,
      userRole: req.session.user.role,
    });
    Object.assign(data, permitted.data);
    const dynamicCheck = validateValuesAgainstFormConfig({
      config: formConfig,
      data,
      customFields: permitted.customFields,
      userRole: req.session.user.role,
      draft,
    });
    const errors = { ...validateSubmission(data, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const id = randomUUID();

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [candRec, reqRec] = await Promise.all([
        data.candidate_id ? client.from("ats_records").select("name").eq("id", data.candidate_id).maybeSingle() : Promise.resolve({ data: null }),
        data.requirement_id ? client.from("ats_records").select("name").eq("id", data.requirement_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const status = draft ? "Draft" : data.stage;
      const name = (candRec.data || reqRec.data)
        ? `${candRec.data?.name ?? "Draft candidate"} — ${reqRec.data?.name ?? "Draft requirement"}`
        : "Draft submission";
      const { error: rErr } = await client.from("ats_records").insert({
        id, module: "Submissions", name, detail: `${data.engagement_type ?? ""} · ${data.location ?? ""}`.trim(),
        status, owner: user.name, created_by: user.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create submission record.");
      const subRow = { record_id: id, version: 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) {
        if (dateFields.has(key)) subRow[key] = data[key] ? new Date(data[key]).toISOString() : null;
        else subRow[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      }
      const { error: sErr } = await client.from("ats_submissions").insert(subRow);
      throwIfDataError(sErr, "Failed to create submission.");
      await logActivityAmplify({ recordId: id, module: "Submissions", action: "created", actorId: user.id, actorName: user.name, changes: { stage: { from: null, to: status } } });
      return res.status(201).json(await readSubmissionAmplify(id));
    }
    const created = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const columns = fields.map((key) => `\`${key}\``);
      const values = fields.map((key) => dbValue(key, data[key]));
      const status = draft ? "Draft" : data.stage;
      const [names] = await connection.execute(
        `SELECT candidate.name AS candidate_name, requirement.name AS requirement_name
         FROM ats_records candidate LEFT JOIN ats_records requirement ON requirement.id = ? WHERE candidate.id = ? LIMIT 1`,
        [data.requirement_id ?? null, data.candidate_id ?? null],
      );
      const name = names.length
        ? `${names[0].candidate_name ?? "Draft candidate"} — ${names[0].requirement_name ?? "Draft requirement"}`
        : "Draft submission";
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, 'Submissions', ?, ?, ?, ?, ?)",
        [id, name, `${data.engagement_type ?? ""} · ${data.location ?? ""}`.trim(), status, user.name, user.id],
      );
      await connection.execute(
        `INSERT INTO ats_submissions (record_id, ${columns.join(", ")}, version, is_draft, updated_by)
         VALUES (${["? ", ...columns.map(() => "?"), "1", "?", "?"].join(", ")})`,
        [id, ...values, draft, user.id],
      );
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: "Submissions", action: "created", actorId: user.id, actorName: user.name,
        changes: { stage: { from: null, to: status } },
      });
      return { id };
    });
    if (created.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: created.referenceErrors });
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.custom_fields, r.updated_at AS updated, s.*,
       candidate.name AS candidate_name, requirement.name AS requirement_name
       FROM ats_records r JOIN ats_submissions s ON s.record_id = r.id
       LEFT JOIN ats_records candidate ON candidate.id = s.candidate_id
       LEFT JOIN ats_records requirement ON requirement.id = s.requirement_id
       WHERE r.id = ? LIMIT 1`,
      [created.id],
    );
    return res.status(201).json(toRecord(rows[0]));
  });

  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.stage ??= "Draft";
    data.rtr_status ??= "Pending";
    if (data.stage === "Approved" && req.session.user.role !== "admin") {
      return res.status(403).json({ message: "Only an administrator can approve a submission." });
    }
    data.approved_by = data.stage === "Approved" ? req.session.user.id : null;
    const errors = validateSubmission(data, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const formConfig = await loadFormConfigAny(pool, "Submissions");

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_submissions").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Submission not found." });
      if (Number(req.body?.version) !== Number(existing.version)) return res.status(409).json({ message: "This submission changed since it was opened. Reload it before saving." });
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: existing, previousCustomFields: parent?.custom_fields ?? {}, userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const patch = { version: Number(existing.version) + 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) {
        if (dateFields.has(key)) patch[key] = data[key] ? new Date(data[key]).toISOString() : null;
        else patch[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      }
      const { error: uErr } = await client.from("ats_submissions").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update submission.");
      const [candRec, reqRec] = await Promise.all([
        data.candidate_id ? client.from("ats_records").select("name").eq("id", data.candidate_id).maybeSingle() : Promise.resolve({ data: null }),
        data.requirement_id ? client.from("ats_records").select("name").eq("id", data.requirement_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const status = draft ? "Draft" : data.stage;
      await client.from("ats_records").update({
        name: (candRec.data || reqRec.data) ? `${candRec.data?.name ?? "Draft candidate"} — ${reqRec.data?.name ?? "Draft requirement"}` : "Draft submission",
        detail: `${data.engagement_type ?? ""} · ${data.location ?? ""}`.trim(),
        status,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      await logActivityAmplify({ recordId: req.params.id, module: "Submissions", action: "updated", actorId: user.id, actorName: user.name, changes: { stage: { from: existing.stage, to: status } } });
      return res.json(await readSubmissionAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT s.*, r.custom_fields FROM ats_submissions s JOIN ats_records r ON r.id = s.record_id WHERE s.record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (Number(req.body?.version) !== Number(rows[0].version)) return { conflict: true };
      const previousCustom = parseCustomFields(rows[0].custom_fields);
      const permitted = applyFieldPermissions({
        config: formConfig,
        data,
        customFields: req.body?.custom_fields,
        previousData: rows[0],
        previousCustomFields: previousCustom,
        userRole: user.role,
      });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({
        config: formConfig,
        data,
        customFields: permitted.customFields,
        userRole: user.role,
        draft,
      });
      if (Object.keys(dynamicCheck.errors).length) return { referenceErrors: dynamicCheck.errors };
      data.submitted_at = data.stage === "Submitted" && rows[0].stage !== "Submitted"
        ? new Date().toISOString()
        : rows[0].submitted_at;
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      await connection.execute(
        `UPDATE ats_submissions SET ${fields.map((key) => `\`${key}\` = ?`).join(", ")}, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [...fields.map((key) => dbValue(key, data[key])), draft, user.id, req.params.id],
      );
      const status = draft ? "Draft" : data.stage;
      await connection.execute(
        "UPDATE ats_records SET status = ?, detail = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [status, `${data.engagement_type ?? ""} · ${data.location ?? ""}`.trim(), req.params.id],
      );
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: "Submissions", action: "updated", actorId: user.id, actorName: user.name,
        changes: { stage: { from: rows[0].stage, to: status } },
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Submission not found." });
    if (result.conflict) return res.status(409).json({ message: "This submission changed since it was opened. Reload it before saving." });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.detail, r.status, r.owner, r.custom_fields, r.updated_at AS updated, s.*,
       candidate.name AS candidate_name, requirement.name AS requirement_name
       FROM ats_records r JOIN ats_submissions s ON s.record_id = r.id
       LEFT JOIN ats_records candidate ON candidate.id = s.candidate_id
       LEFT JOIN ats_records requirement ON requirement.id = s.requirement_id
       WHERE r.id = ? LIMIT 1`,
      [req.params.id],
    );
    return res.json(toRecord(rows[0]));
  });

  return router;
}
