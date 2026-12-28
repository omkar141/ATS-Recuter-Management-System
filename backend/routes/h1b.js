import { randomUUID } from "node:crypto";
import express from "express";
import { decryptH1BPersonal, encryptH1BPersonal, maskH1BPersonal } from "../lib/h1b-crypto.js";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { isoDate, isoDateTime } from "../lib/date-values.js";
import { parseCustomFields, persistCustomFields, loadFormConfig, validateValuesAgainstFormConfig } from "../lib/form-rules.js";

const stages = ["Draft", "Lead", "Intake", "LCA", "Petition", "RFE", "Approved", "Joining", "Joined", "On Hold", "Denied", "Dropped", "Closed"];
const lcaStatuses = ["Draft", "Filed", "Certified", "Denied"];
const documentTypes = [
  "Passport", "Visa stamp", "I-94", "I-797 notice", "Pay stubs", "W-2", "Resume", "Degrees",
  "Transcripts", "Credential evaluation", "Experience letters", "SSN card", "Address proof",
];
const documentStatuses = ["Needed", "Requested", "Received", "Verified", "Expired"];
const costTypes = ["Filing", "Legal", "Premium", "Other"];
const fields = [
  "candidate_id", "owner_id", "source", "lead_date", "legal_name", "birth_country", "citizenship_country",
  "passport_expiry", "visa_type", "current_employer", "employer_city", "job_title", "current_wage",
  "receipt_no_current", "i797_from", "i797_to", "i94_no", "i94_expiry", "h1b_first_start", "max_out_date",
  "last_pay_date", "in_us", "dependents_count", "offer_title", "offer_wage", "proposed_start",
  "worksite_address", "client_id", "requirement_id", "lca_number", "soc_code", "wage_level",
  "prevailing_wage", "lca_filed_on", "lca_certified_on", "lca_status", "attorney_id", "petition_type",
  "premium", "filed_on", "receipt_no", "decision", "decided_on", "approval_from", "approval_to",
  "rfe_received_on", "rfe_due_on", "rfe_responded_on", "rfe_notes", "counsel_confirmed", "counsel_note",
  "joined_on", "stage", "next_action", "next_action_due", "drop_reason",
];
const dateFields = new Set([
  "lead_date", "passport_expiry", "i797_from", "i797_to", "i94_expiry", "h1b_first_start", "max_out_date",
  "last_pay_date", "proposed_start", "lca_filed_on", "lca_certified_on", "filed_on", "decided_on",
  "approval_from", "approval_to", "rfe_received_on", "rfe_due_on", "rfe_responded_on", "joined_on", "next_action_due",
]);
const numericFields = new Set(["current_wage", "offer_wage", "prevailing_wage", "dependents_count"]);
const textLimits = {
  source: 100, legal_name: 200, birth_country: 100, citizenship_country: 100, visa_type: 100,
  current_employer: 200, employer_city: 100, job_title: 200, receipt_no_current: 100, i94_no: 100,
  offer_title: 200, worksite_address: 255, lca_number: 100, soc_code: 32, wage_level: 32,
  lca_status: 16, petition_type: 100, receipt_no: 100, decision: 32, stage: 32, next_action: 200,
};
const sensitiveFields = ["date_of_birth", "passport_no", "ssn"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validate(data, documents, costs, draft) {
  const errors = {};
  for (const [key, maximum] of Object.entries(textLimits)) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") data[key] = value.trim();
  }
  if (!draft) {
    for (const key of ["legal_name", "stage", "next_action_due"]) {
      if (!data[key]) errors[key] = "This field is required.";
    }
  }
  if (data.stage && !stages.includes(data.stage)) errors.stage = "Choose a valid H1B case stage.";
  if (data.lca_status && !lcaStatuses.includes(data.lca_status)) errors.lca_status = "Choose a valid LCA status.";
  if (data.filed_on && !data.receipt_no?.trim()) errors.receipt_no = "A receipt number is required when the petition is filed.";
  if (data.stage === "Joined" && data.counsel_confirmed !== true) errors.counsel_confirmed = "Counsel confirmation is required before joining.";
  if (data.in_us !== undefined && data.in_us !== null && typeof data.in_us !== "boolean") errors.in_us = "Choose yes or no.";
  if (data.premium !== undefined && data.premium !== null && typeof data.premium !== "boolean") errors.premium = "Choose yes or no.";
  if (data.counsel_confirmed !== undefined && data.counsel_confirmed !== null && typeof data.counsel_confirmed !== "boolean") {
    errors.counsel_confirmed = "Choose yes or no.";
  }
  if (data.decision && !["Pending", "Approved", "Denied", "RFE"].includes(data.decision)) {
    errors.decision = "Choose a valid petition decision.";
  }
  if (data.personal !== undefined && !isObject(data.personal)) errors.personal = "Enter valid personal information.";
  for (const key of sensitiveFields) {
    const value = data.personal?.[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > 100)) {
      errors[key] = "Enter a valid value.";
    }
  }
  if (data.personal?.date_of_birth && !validDate(data.personal.date_of_birth)) errors.date_of_birth = "Enter a valid date of birth.";
  if (data.personal?.ssn && !/^(?:\d{9}|\d{3}-\d{2}-\d{4})$/.test(data.personal.ssn)) errors.ssn = "Enter a valid SSN.";
  for (const key of dateFields) {
    if (data[key] && !validDate(data[key])) errors[key] = "Enter a valid date.";
  }
  for (const key of numericFields) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    const isCount = key === "dependents_count";
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (isCount && !Number.isInteger(value))) {
      errors[key] = "Enter a valid non-negative number.";
    }
  }
  for (const key of ["current_wage", "offer_wage", "prevailing_wage"]) {
    if (data[key] != null && data[key] > 9_999_999_999.99) errors[key] = "Enter a valid wage.";
  }
  if (!Array.isArray(documents)) errors.documents = "Documents must be a list.";
  else documents.forEach((row, index) => {
    if (!isObject(row) || !documentTypes.includes(row.type)) errors[`documents.${index}.type`] = "Choose a valid document type.";
    if (row?.status && !documentStatuses.includes(row.status)) errors[`documents.${index}.status`] = "Choose a valid document status.";
    if (row?.expiry && !validDate(row.expiry)) errors[`documents.${index}.expiry`] = "Enter a valid expiry date.";
    if (row?.remarks != null && (typeof row.remarks !== "string" || row.remarks.length > 1000)) errors[`documents.${index}.remarks`] = "Remarks are too long.";
    if (row?.file != null && (!isObject(row.file) || typeof row.file.id !== "string" || typeof row.file.name !== "string")) {
      errors[`documents.${index}.file`] = "Choose a valid uploaded file.";
    }
  });
  if (!Array.isArray(costs)) errors.costs = "Costs must be a list.";
  else costs.forEach((row, index) => {
    if (!isObject(row) || !costTypes.includes(row.type)) errors[`costs.${index}.type`] = "Choose a valid cost type.";
    if (typeof row?.amount !== "number" || !Number.isFinite(row.amount) || row.amount < 0 || row.amount > 9_999_999_999.99) {
      errors[`costs.${index}.amount`] = "Enter a valid non-negative amount.";
    }
    if (row?.paid_date && !validDate(row.paid_date)) errors[`costs.${index}.paid_date`] = "Enter a valid paid date.";
    if (row?.paid_by != null && (typeof row.paid_by !== "string" || row.paid_by.length > 100)) errors[`costs.${index}.paid_by`] = "Paid by is too long.";
  });
  return errors;
}

function maskRecord(row) {
  const encrypted = typeof row.encrypted_personal === "string" ? JSON.parse(row.encrypted_personal) : row.encrypted_personal;
  const masked = typeof row.masked_personal === "string" ? JSON.parse(row.masked_personal) : row.masked_personal;
  delete row.encrypted_personal;
  delete row.masked_personal;
  row.personal = masked;
  for (const key of dateFields) row[key] = isoDate(row[key]);
  row.updated = isoDateTime(row.updated);
  row.version = Number(row.version);
  row.is_draft = Boolean(row.is_draft);
  return { ...row, _encrypted_personal: encrypted };
}

async function saveChildren(connection, caseId, documents, costs) {
  await connection.execute("DELETE FROM ats_h1b_documents WHERE case_id = ?", [caseId]);
  await connection.execute("DELETE FROM ats_h1b_costs WHERE case_id = ?", [caseId]);
  for (const [position, row] of documents.entries()) {
    await connection.execute(
      "INSERT INTO ats_h1b_documents (id, case_id, type, file, status, expiry, verified_by, remarks, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [randomUUID(), caseId, row.type, row.file ? JSON.stringify(row.file) : null, row.status ?? "Needed", row.expiry || null, row.verified_by ?? null, row.remarks ?? null, position],
    );
  }
  for (const [position, row] of costs.entries()) {
    await connection.execute(
      "INSERT INTO ats_h1b_costs (id, case_id, type, amount, paid_by, paid_date, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [randomUUID(), caseId, row.type, row.amount, row.paid_by ?? null, row.paid_date || null, position],
    );
  }
}

async function getCase(pool, id) {
  const [rows] = await pool.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.status, r.owner, r.custom_fields, r.updated_at AS updated, h.*
     FROM ats_records r JOIN ats_h1b_cases h ON h.record_id = r.id WHERE r.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const record = maskRecord(rows[0]);
  const [documents] = await pool.execute("SELECT id, type, file, status, expiry, verified_by, remarks, position FROM ats_h1b_documents WHERE case_id = ? ORDER BY position", [id]);
  const [costs] = await pool.execute("SELECT id, type, amount, paid_by, paid_date, position FROM ats_h1b_costs WHERE case_id = ? ORDER BY position", [id]);
  for (const row of documents) {
    if (typeof row.file === "string") row.file = JSON.parse(row.file);
    row.expiry = isoDate(row.expiry);
  }
  for (const row of costs) row.paid_date = isoDate(row.paid_date);
  record.documents = documents;
  record.costs = costs.map((row) => ({ ...row, amount: Number(row.amount) }));
  record.custom_fields = parseCustomFields(record.custom_fields);
  delete record._encrypted_personal;
  return record;
}

function requireAdmin(req, res, next) {
  if (req.session.user.role !== "admin") return res.status(403).json({ message: "H1B case access is restricted to administrators." });
  return next();
}

function normalizeH1BInput(data) {
  for (const key of fields) {
    if (data[key] === "") data[key] = null;
  }
  return data;
}

export function createH1BRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession, requireAdmin);

  router.get("/lookups", async (_req, res) => {
    const [candidates] = await pool.execute(
      "SELECT c.record_id AS id, r.name FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id WHERE c.is_draft = FALSE ORDER BY r.name LIMIT 1000",
    );
    const [clients] = await pool.execute(
      "SELECT c.record_id AS id, r.name FROM ats_companies c JOIN ats_records r ON r.id = c.record_id WHERE c.entity_type = 'client' AND c.is_draft = FALSE ORDER BY r.name LIMIT 1000",
    );
    const [requirements] = await pool.execute(
      "SELECT q.record_id AS id, r.name FROM ats_requirements q JOIN ats_records r ON r.id = q.record_id WHERE q.is_draft = FALSE ORDER BY r.name LIMIT 1000",
    );
    const [users] = await pool.execute("SELECT id, name FROM `user` ORDER BY name LIMIT 1000");
    return res.json({ candidates, clients, requirements, users });
  });

  router.get("/", async (_req, res) => {
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, r.status, r.owner, r.updated_at AS updated, h.legal_name, h.stage, h.next_action, h.next_action_due,
       h.encrypted_personal, h.masked_personal, h.version, h.is_draft
       FROM ats_records r JOIN ats_h1b_cases h ON h.record_id = r.id ORDER BY h.next_action_due LIMIT 500`,
    );
    return res.json(rows.map((row) => {
      const record = maskRecord(row);
      delete record._encrypted_personal;
      return record;
    }));
  });

  router.get("/:id", async (req, res) => {
    const record = await getCase(pool, req.params.id);
    if (!record) return res.status(404).json({ message: "H1B case not found." });
    return res.json(record);
  });

  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const personal = isObject(data.personal) ? data.personal : {};
    const documents = req.body?.documents ?? [];
    const costs = req.body?.costs ?? [];
    const draft = req.body?.draft === true;
    data.owner_id ||= req.session.user.id;
    data.stage ||= draft ? "Draft" : "Lead";
    normalizeH1BInput(data);
    const formConfig = await loadFormConfig(pool, "H1B");
    const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: req.body?.custom_fields, userRole: req.session.user.role, draft });
    const errors = { ...validate(data, documents, costs, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const id = randomUUID();
    const encrypted = encryptH1BPersonal(Object.fromEntries(sensitiveFields.map((key) => [key, personal[key] ?? null])));
    const masked = maskH1BPersonal(personal);
    const result = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateReferences(connection, data, documents);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const name = data.legal_name || "H1B case (draft)";
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, 'H1B', ?, ?, ?, ?, ?)",
        [id, name, `${data.stage} · ${data.next_action ?? "No next action"}`, data.stage, req.session.user.name, req.session.user.id],
      );
      await connection.execute(
        `INSERT INTO ats_h1b_cases (record_id, ${fields.map((key) => `\`${key}\``).join(", ")}, encrypted_personal, masked_personal, version, is_draft, updated_by)
         VALUES (${["?", ...fields.map(() => "?"), "?", "?", "1", "?", "?"].join(", ")})`,
        [id, ...fields.map((key) => data[key] ?? null), JSON.stringify(encrypted), JSON.stringify(masked), draft, req.session.user.id],
      );
      await saveChildren(connection, id, documents, costs);
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: "H1B", action: "created", actorId: req.session.user.id, actorName: req.session.user.name,
        changes: { stage: { from: null, to: data.stage } },
      });
      return { id };
    });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.status(201).json(await getCase(pool, id));
  });

  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const personal = isObject(data.personal) ? data.personal : {};
    const documents = req.body?.documents ?? [];
    const costs = req.body?.costs ?? [];
    const draft = req.body?.draft === true;
    data.owner_id ||= req.session.user.id;
    data.stage ||= draft ? "Draft" : "Lead";
    normalizeH1BInput(data);
    const formConfig = await loadFormConfig(pool, "H1B");
    const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: req.body?.custom_fields, userRole: req.session.user.role, draft });
    const errors = { ...validate(data, documents, costs, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT * FROM ats_h1b_cases WHERE record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (Number(req.body?.version) !== Number(rows[0].version)) return { conflict: true };
      const referenceErrors = await validateReferences(connection, data, documents);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const existingEncrypted = typeof rows[0].encrypted_personal === "string" ? JSON.parse(rows[0].encrypted_personal) : rows[0].encrypted_personal;
      const priorPersonal = decryptH1BPersonal(existingEncrypted);
      const mergedPersonal = Object.fromEntries(sensitiveFields.map((key) => [
        key,
        Object.hasOwn(personal, key) ? personal[key] : priorPersonal[key] ?? null,
      ]));
      const encrypted = encryptH1BPersonal(mergedPersonal);
      const masked = maskH1BPersonal(mergedPersonal);
      await connection.execute(
        `UPDATE ats_h1b_cases SET ${fields.map((key) => `\`${key}\` = ?`).join(", ")}, encrypted_personal = ?, masked_personal = ?, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [...fields.map((key) => data[key] ?? null), JSON.stringify(encrypted), JSON.stringify(masked), draft, req.session.user.id, req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [data.legal_name || "H1B case (draft)", `${data.stage} · ${data.next_action ?? "No next action"}`, data.stage, req.params.id],
      );
      await saveChildren(connection, req.params.id, documents, costs);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: "H1B", action: "updated", actorId: req.session.user.id, actorName: req.session.user.name,
        changes: { stage: { from: rows[0].stage, to: data.stage } },
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "H1B case not found." });
    if (result.conflict) return res.status(409).json({ message: "This H1B case changed since it was opened. Reload it before saving." });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.json(await getCase(pool, req.params.id));
  });

  router.post("/:id/reveal", async (req, res) => {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    const requested = req.body?.fields;
    if (!reason || reason.length > 500) return res.status(400).json({ message: "Provide a reason of 1–500 characters for revealing personal data." });
    if (!Array.isArray(requested) || requested.length < 1 || requested.some((field) => !sensitiveFields.includes(field))) {
      return res.status(400).json({ message: "Choose one or more valid personal fields to reveal." });
    }
    const [rows] = await pool.execute("SELECT encrypted_personal FROM ats_h1b_cases WHERE record_id = ? LIMIT 1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: "H1B case not found." });
    const encrypted = typeof rows[0].encrypted_personal === "string" ? JSON.parse(rows[0].encrypted_personal) : rows[0].encrypted_personal;
    const personal = decryptH1BPersonal(encrypted);
    const revealed = Object.fromEntries(requested.map((field) => [field, personal[field] ?? null]));
    await pool.execute(
      "INSERT INTO ats_h1b_reveal_log (id, case_id, actor_id, reason, fields) VALUES (?, ?, ?, ?, ?)",
      [randomUUID(), req.params.id, req.session.user.id, reason, JSON.stringify(requested)],
    );
    return res.json({ personal: revealed });
  });

  return router;
}

async function validateReferences(connection, data, documents) {
  const errors = {};
  const references = [
    ["candidate_id", "SELECT record_id FROM ats_candidates WHERE record_id = ? AND is_draft = FALSE LIMIT 1", "Choose a saved candidate."],
    ["client_id", "SELECT record_id FROM ats_companies WHERE record_id = ? AND entity_type = 'client' AND is_draft = FALSE LIMIT 1", "Choose a saved client."],
    ["requirement_id", "SELECT record_id FROM ats_requirements WHERE record_id = ? AND is_draft = FALSE LIMIT 1", "Choose a saved requirement."],
  ];
  for (const [field, query, message] of references) {
    if (!data[field]) continue;
    const [rows] = await connection.execute(query, [data[field]]);
    if (!rows.length) errors[field] = message;
  }
  if (data.attorney_id) {
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.attorney_id]);
    if (!rows.length) errors.attorney_id = "Choose an existing workspace user.";
  }
  if (data.owner_id) {
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.owner_id]);
    if (!rows.length) errors.owner_id = "Choose an existing workspace user.";
  }
  const fileIds = documents.filter((row) => isObject(row) && isObject(row.file)).map((row) => row.file.id).filter((id) => typeof id === "string");
  if (fileIds.length) {
    const [rows] = await connection.execute(`SELECT id FROM ats_uploads WHERE id IN (${fileIds.map(() => "?").join(",")})`, fileIds);
    const available = new Set(rows.map((row) => row.id));
    documents.forEach((row, index) => {
      if (row?.file?.id && !available.has(row.file.id)) errors[`documents.${index}.file`] = "The uploaded file is no longer available.";
    });
  }
  return errors;
}
