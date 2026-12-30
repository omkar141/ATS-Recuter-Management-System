import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, loadFormConfigAny, logActivityAmplify, readChildRowsAmplify, replaceChildRowsAmplify, throwIfDataError } from "../lib/amplify-crud.js";

function sanitizeCandidateField(key, value) {
  if (value === "" && !["first_name", "last_name", "country"].includes(key)) return null;
  if (value === undefined) return undefined;
  return value;
}

async function readCandidateAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: candidate, error } = await client.from("ats_candidates").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load candidate.");
  if (!candidate) return null;
  const parent = await fetchParentRecordAmplify(id);
  const [education, work_history, references, documents] = await Promise.all([
    readChildRowsAmplify("ats_candidate_education", "candidate_id", id),
    readChildRowsAmplify("ats_candidate_work_history", "candidate_id", id),
    readChildRowsAmplify("ats_candidate_references", "candidate_id", id),
    readChildRowsAmplify("ats_candidate_documents", "candidate_id", id),
  ]);
  return {
    ...candidate,
    id: parent?.id ?? id,
    module: parent?.module ?? moduleName,
    name: parent?.name ?? "",
    detail: parent?.detail ?? "",
    email: parent?.email ?? null,
    status: parent?.status ?? "Draft",
    owner: parent?.owner ?? "",
    updated: parent?.updated_at ?? candidate.updated_at,
    custom_fields: parent?.custom_fields ?? {},
    version: Number(candidate.version ?? 1),
    is_draft: Boolean(candidate.is_draft),
    do_not_contact: Boolean(candidate.do_not_contact),
    repeats: {
      education: education.map(({ candidate_id, position, ...rest }) => rest),
      work_history: work_history.map(({ candidate_id, position, ...rest }) => rest),
      references: references.map(({ candidate_id, position, ...rest }) => rest),
      documents: documents.map(({ candidate_id, position, ...rest }) => rest),
    },
  };
}

const moduleName = "Candidates";
const candidateFields = [
  "first_name", "middle_name", "last_name", "alt_email", "phone", "alt_phone", "linkedin_url",
  "address", "city", "state", "zip", "country", "relocation", "preferred_locations",
  "work_mode_pref", "work_auth", "visa_expiry", "visa_sponsor", "current_title", "current_employer",
  "total_exp", "us_exp", "relevant_exp", "primary_skills", "secondary_skills", "summary",
  "certifications", "engagement_prefs", "rate_w2", "rate_c2c", "salary_fte", "current_rate",
  "availability", "available_on", "notice_days", "vendor_id", "vendor_contact_id", "source",
  "referred_by", "consent_given", "do_not_contact", "owner_id", "tags", "notes", "resume_file",
];
const repeatDefinitions = {
  education: { table: "ats_candidate_education", fields: ["degree", "major", "university", "country", "year"] },
  work_history: { table: "ats_candidate_work_history", fields: ["employer", "client", "title", "start_date", "end_date", "description"] },
  references: { table: "ats_candidate_references", fields: ["name", "company", "relation", "email", "phone"] },
  documents: { table: "ats_candidate_documents", fields: ["type", "file", "expiry"] },
};
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9 ().-]{7,24}$/;
const dateFields = new Set(["visa_expiry", "available_on", "start_date", "end_date", "expiry"]);
const jsonFields = new Set(["preferred_locations", "primary_skills", "secondary_skills", "certifications", "engagement_prefs", "tags", "resume_file", "file"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function databaseValue(key, value) {
  if (dateFields.has(key) && value === "") return null;
  if (jsonFields.has(key) && value !== null && value !== undefined) return JSON.stringify(value);
  return value;
}

function validateFile(file) {
  return isObject(file) && typeof file.id === "string" && typeof file.name === "string" && typeof file.mimeType === "string";
}

function normalizeCandidateName(data) {
  return [data.first_name, data.middle_name, data.last_name].filter((value) => typeof value === "string" && value.trim()).join(" ");
}

function validateCandidate(data, sourceRepeats, draft) {
  const errors = {};
  const required = [
    "first_name", "last_name", "email", "phone", "country", "relocation", "work_auth",
    "current_title", "total_exp", "primary_skills", "engagement_prefs", "availability", "source",
    "consent_given", "resume_file",
  ];
  if (!draft) {
    for (const key of required) {
      const value = data[key];
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        errors[key] = "This field is required.";
      }
    }
  }

  const maxLengths = {
    first_name: 100, middle_name: 100, last_name: 100, email: 254, alt_email: 254,
    phone: 32, alt_phone: 32, linkedin_url: 2048, address: 255, city: 100, state: 100,
    zip: 20, country: 100, relocation: 32, work_mode_pref: 32, work_auth: 50,
    visa_sponsor: 255, current_title: 200, current_employer: 200, availability: 32,
    source: 100, referred_by: 255,
  };
  for (const [key, maximum] of Object.entries(maxLengths)) {
    if (data[key] !== undefined && data[key] !== null && (typeof data[key] !== "string" || data[key].length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    }
    if (typeof data[key] === "string") data[key] = data[key].trim();
  }
  for (const key of ["email", "alt_email"]) {
    if (data[key] && !emailPattern.test(data[key])) errors[key] = "Enter a valid email address.";
  }
  for (const key of ["phone", "alt_phone"]) {
    if (data[key] && !phonePattern.test(data[key])) errors[key] = "Enter a valid phone number.";
  }
  if (data.linkedin_url) {
    try {
      const url = new URL(data.linkedin_url);
      if (url.protocol !== "https:" || !/(^|\.)linkedin\.com$/i.test(url.hostname)) errors.linkedin_url = "Enter a valid LinkedIn URL.";
    } catch {
      errors.linkedin_url = "Enter a valid LinkedIn URL.";
    }
  }
  for (const key of ["total_exp", "us_exp", "relevant_exp"]) {
    if (data[key] !== undefined && data[key] !== null && (typeof data[key] !== "number" || data[key] < 0 || data[key] > 50)) {
      errors[key] = "Experience must be between 0 and 50 years.";
    }
  }
  for (const key of ["primary_skills", "secondary_skills"]) {
    if (Array.isArray(data[key]) && data[key].some((skill) => !isObject(skill)
      || typeof skill.name !== "string" || !skill.name.trim()
      || typeof skill.years !== "number" || skill.years < 0 || skill.years > 50)) {
      errors[key] = "Each skill needs a name and years of experience from 0 to 50.";
    }
  }
  for (const key of ["rate_w2", "rate_c2c", "salary_fte", "current_rate"]) {
    if (data[key] !== undefined && data[key] !== null && (typeof data[key] !== "number" || data[key] < 0 || data[key] > 999999999)) {
      errors[key] = "Enter a valid non-negative amount.";
    }
  }
  if (data.notice_days !== undefined && data.notice_days !== null && (!Number.isInteger(data.notice_days) || data.notice_days < 0 || data.notice_days > 3650)) {
    errors.notice_days = "Enter a notice period from 0 to 3650 days.";
  }
  for (const key of ["visa_expiry", "available_on"]) {
    if (data[key] && !validDate(data[key])) errors[key] = "Enter a valid date.";
  }
  if (data.work_auth && !["US Citizen", "Green Card"].includes(data.work_auth) && !draft && !data.visa_expiry) {
    errors.visa_expiry = "Visa expiry is required for this work authorization.";
  }
  for (const key of ["preferred_locations", "primary_skills", "secondary_skills", "certifications", "engagement_prefs", "tags"]) {
    if (data[key] !== undefined && data[key] !== null && (!Array.isArray(data[key]) || data[key].some((value) => typeof value !== "string" && !isObject(value)))) {
      errors[key] = "Enter a valid list of values.";
    }
  }
  for (const key of ["consent_given", "do_not_contact"]) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== "boolean") errors[key] = "Choose yes or no.";
  }
  if (!draft && data.consent_given === false && data.do_not_contact !== true) {
    errors.consent_given = "Consent is required unless the candidate is marked Do not contact.";
  }
  if (data.resume_file !== undefined && data.resume_file !== null && !validateFile(data.resume_file)) {
    errors.resume_file = "Upload a valid resume.";
  }
  if (!draft && Array.isArray(data.engagement_prefs)) {
    if (data.engagement_prefs.includes("W2") && !data.rate_w2) errors.rate_w2 = "W2 rate is required for the selected engagement type.";
    if (data.engagement_prefs.includes("C2C") && !data.rate_c2c) errors.rate_c2c = "C2C rate is required for the selected engagement type.";
    if (data.engagement_prefs.includes("FTE") && !data.salary_fte) errors.salary_fte = "FTE salary is required for the selected engagement type.";
    if (data.engagement_prefs.includes("C2C") && !data.vendor_id) errors.vendor_id = "A vendor is required for C2C.";
    if (data.engagement_prefs.includes("C2C") && !data.vendor_contact_id) errors.vendor_contact_id = "A vendor contact is required for C2C.";
  }

  const repeats = {};
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    const rows = sourceRepeats?.[section] ?? [];
    if (!Array.isArray(rows)) {
      errors[`repeats.${section}`] = "This section must be a list.";
      repeats[section] = [];
      continue;
    }
    repeats[section] = rows.filter((source) => isObject(source) && definition.fields.some((key) => source[key] !== undefined && source[key] !== null && source[key] !== "")).map((source, index) => {
      const row = {};
      for (const key of definition.fields) {
        const value = source[key];
        if (["email"].includes(key) && value && (typeof value !== "string" || value.length > 254 || !emailPattern.test(value))) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid email address.";
        }
        if (["phone"].includes(key) && value && (typeof value !== "string" || !phonePattern.test(value))) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid phone number.";
        }
        if (["year"].includes(key) && value !== undefined && value !== null && (!Number.isInteger(Number(value)) || Number(value) < 1900 || Number(value) > new Date().getUTCFullYear() + 10)) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid year.";
        }
        if (dateFields.has(key) && value && !validDate(value)) errors[`repeats.${section}.${index}.${key}`] = "Enter a valid date.";
        if (key === "file" && value && !validateFile(value)) errors[`repeats.${section}.${index}.${key}`] = "Select a valid uploaded file.";
        row[key] = value ?? null;
      }
      if (section === "documents" && !draft && (!row.type || !row.file)) {
        if (!row.type) errors[`repeats.${section}.${index}.type`] = "Document type is required.";
        if (!row.file) errors[`repeats.${section}.${index}.file`] = "Document file is required.";
      }
      return row;
    });
  }
  return { errors, repeats };
}

async function validateLookups(connection, data, repeats, candidateId, activeOnly) {
  const errors = {};
  const lookups = [
    ["country", "country"], ["state", "us_state"], ["relocation", "relocation"],
    ["work_mode_pref", "work_mode"], ["work_auth", "visa_type"], ["availability", "availability"],
    ["source", "candidate_source"], ["engagement_prefs", "engagement_type"],
  ];
  for (const [field, key] of lookups) {
    const values = (Array.isArray(data[field]) ? data[field] : [data[field]]).filter(Boolean);
    if (!values.length) continue;
    const placeholders = values.map(() => "?").join(", ");
    const [rows] = await connection.execute(
      `SELECT value FROM ats_master_data WHERE list_key = ? AND value IN (${placeholders})${activeOnly ? " AND is_active = TRUE" : ""}`,
      [key, ...values],
    );
    const valid = new Set(rows.map((row) => row.value));
    if (values.some((value) => !valid.has(value))) errors[field] = `Choose an available ${field.replaceAll("_", " ")} value.`;
  }
  for (const key of ["primary_skills", "secondary_skills"]) {
    const values = Array.isArray(data[key]) ? data[key].map((skill) => isObject(skill) ? skill.name : skill).filter(Boolean) : [];
    if (!values.length) continue;
    const placeholders = values.map(() => "?").join(", ");
    const [rows] = await connection.execute(
      `SELECT value FROM ats_master_data WHERE list_key = 'skills' AND value IN (${placeholders})${activeOnly ? " AND is_active = TRUE" : ""}`,
      values,
    );
    const valid = new Set(rows.map((row) => row.value));
    if (values.some((value) => !valid.has(value))) errors[key] = "Choose available skill values.";
  }
  for (const [section, rows] of Object.entries(repeats)) {
    if (section !== "documents") continue;
    for (const [index, row] of rows.entries()) {
      if (!row.type) continue;
      const [matches] = await connection.execute(
        `SELECT value FROM ats_master_data WHERE list_key = 'document_type' AND value = ?${activeOnly ? " AND is_active = TRUE" : ""} LIMIT 1`,
        [row.type],
      );
      if (!matches.length) errors[`repeats.documents.${index}.type`] = "Choose an available document type.";
    }
  }

  if (data.vendor_id) {
    const [vendors] = await connection.execute(
      "SELECT record_id FROM ats_companies WHERE record_id = ? AND entity_type = 'vendor' LIMIT 1",
      [data.vendor_id],
    );
    if (!vendors.length) errors.vendor_id = "Choose an existing vendor.";
  }
  if (data.vendor_contact_id && data.vendor_id) {
    const [contacts] = await connection.execute(
      "SELECT id FROM ats_company_contacts WHERE id = ? AND company_id = ? LIMIT 1",
      [data.vendor_contact_id, data.vendor_id],
    );
    if (!contacts.length) errors.vendor_contact_id = "Choose a contact belonging to the selected vendor.";
  }
  if (data.owner_id) {
    const [users] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.owner_id]);
    if (!users.length) errors.owner_id = "Choose an existing workspace user.";
  }
  if (data.resume_file?.id) {
    const [files] = await connection.execute("SELECT id FROM ats_uploads WHERE id = ? LIMIT 1", [data.resume_file.id]);
    if (!files.length) errors.resume_file = "The uploaded resume is no longer available.";
  }
  for (const [section, rows] of Object.entries(repeats)) {
    if (section !== "documents") continue;
    for (const [index, row] of rows.entries()) {
      if (!row.file?.id) continue;
      const [files] = await connection.execute("SELECT id FROM ats_uploads WHERE id = ? LIMIT 1", [row.file.id]);
      if (!files.length) errors[`repeats.documents.${index}.file`] = "The uploaded document is no longer available.";
    }
  }

  const duplicateChecks = [
    ["email", data.email, "SELECT r.id FROM ats_records r JOIN ats_candidates c ON c.record_id = r.id WHERE (r.email = ? OR c.alt_email = ?) AND r.id <> ? LIMIT 1"],
    ["alt_email", data.alt_email, "SELECT r.id FROM ats_records r JOIN ats_candidates c ON c.record_id = r.id WHERE (r.email = ? OR c.alt_email = ?) AND r.id <> ? LIMIT 1"],
    ["phone", data.phone, "SELECT record_id FROM ats_candidates WHERE (phone = ? OR alt_phone = ?) AND record_id <> ? LIMIT 1"],
    ["alt_phone", data.alt_phone, "SELECT record_id FROM ats_candidates WHERE (phone = ? OR alt_phone = ?) AND record_id <> ? LIMIT 1"],
    ["linkedin_url", data.linkedin_url, "SELECT record_id FROM ats_candidates WHERE linkedin_url = ? AND record_id <> ? LIMIT 1"],
  ].filter(([, value]) => typeof value === "string" && value);
  for (const [field, value, query] of duplicateChecks) {
    const values = field === "email" || field === "alt_email" || field === "phone" || field === "alt_phone"
      ? [value, value, candidateId ?? ""]
      : [value, candidateId ?? ""];
    const [matches] = await connection.execute(query, values);
    if (matches.length) errors[field] = "A candidate with this value already exists.";
  }
  return errors;
}

async function readRepeats(connection, candidateId) {
  const repeats = {};
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    const [rows] = await connection.execute(
      `SELECT * FROM ${definition.table} WHERE candidate_id = ? ORDER BY position`,
      [candidateId],
    );
    repeats[section] = rows.map((row) => Object.fromEntries(definition.fields.map((key) => {
      const value = row[key];
      return [key, key === "file" && typeof value === "string" ? JSON.parse(value) : value];
    })));
  }
  return repeats;
}

async function saveRepeats(connection, candidateId, repeats) {
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    await connection.execute(`DELETE FROM ${definition.table} WHERE candidate_id = ?`, [candidateId]);
    for (const [position, row] of repeats[section].entries()) {
      const columns = ["id", "candidate_id", ...definition.fields, "position"];
      const values = [randomUUID(), candidateId, ...definition.fields.map((key) => databaseValue(key, row[key])), position];
      await connection.execute(
        `INSERT INTO ${definition.table} (${columns.map((key) => `\`${key}\``).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        values,
      );
    }
  }
}

async function readCandidate(connection, candidateId) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.email, r.status, r.owner, r.custom_fields, r.updated_at AS updated,
      r.created_at, COALESCE(creator.name, r.created_by) AS created_by,
      c.first_name, c.middle_name, c.last_name, c.alt_email, c.phone, c.alt_phone, c.linkedin_url,
      c.address, c.city, c.state, c.zip, c.country, c.relocation, c.preferred_locations, c.work_mode_pref,
      c.work_auth, c.visa_expiry, c.visa_sponsor, c.current_title, c.current_employer, c.total_exp,
      c.us_exp, c.relevant_exp, c.primary_skills, c.secondary_skills, c.summary, c.certifications,
      c.engagement_prefs, c.rate_w2, c.rate_c2c, c.salary_fte, c.current_rate, c.availability, c.available_on,
      c.notice_days, c.vendor_id, c.vendor_contact_id, c.source, c.referred_by, c.consent_given,
      c.do_not_contact, c.consent_date, c.owner_id, c.tags, c.notes, c.resume_file,
      c.version, c.is_draft, COALESCE(updater.name, c.updated_by) AS updated_by
     FROM ats_records r JOIN ats_candidates c ON c.record_id = r.id
     LEFT JOIN \`user\` creator ON creator.id = r.created_by
     LEFT JOIN \`user\` updater ON updater.id = c.updated_by
     WHERE r.id = ? LIMIT 1`,
    [candidateId],
  );
  if (!rows.length) return null;
  const record = rows[0];
  for (const key of ["preferred_locations", "primary_skills", "secondary_skills", "certifications", "engagement_prefs", "tags", "resume_file"]) {
    if (typeof record[key] === "string") record[key] = JSON.parse(record[key]);
  }
  record.consent_given = record.consent_given === null ? null : Boolean(record.consent_given);
  record.do_not_contact = Boolean(record.do_not_contact);
  record.custom_fields = parseCustomFields(record.custom_fields);
  record.repeats = await readRepeats(connection, candidateId);
  return record;
}

function candidateDetail(data) {
  return [data.primary_skills?.map((skill) => isObject(skill) ? skill.name : skill).join(", "), data.city, data.state].filter(Boolean).join(" · ");
}

export function createCandidatesRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Candidates"));

  router.get("/:id", async (req, res) => {
    const candidate = isAmplifyDataApiEnabled() ? await readCandidateAmplify(req.params.id) : await readCandidate(pool, req.params.id);
    if (!candidate) return res.status(404).json({ message: "Candidate record not found." });
    return res.json(candidate);
  });

  router.post("/", async (req, res) => {
    const body = req.body ?? {};
    const data = isObject(body.data) ? { ...body.data } : {};
    const draft = body.draft === true;
    const formConfig = await loadFormConfigAny(pool, moduleName);
    const permitted = applyFieldPermissions({
      config: formConfig,
      data,
      customFields: body.custom_fields,
      userRole: req.session.user.role,
    });
    const dynamicCheck = validateValuesAgainstFormConfig({
      config: formConfig,
      data: permitted.data,
      customFields: permitted.customFields,
      userRole: req.session.user.role,
      draft,
    });
    const { errors, repeats } = validateCandidate(permitted.data, body.repeats, draft);
    Object.assign(data, permitted.data);
    const mergedErrors = { ...errors, ...dynamicCheck.errors };
    if (Object.keys(mergedErrors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: mergedErrors });

    const sessionUser = req.session.user;
    const candidateId = randomUUID();
    data.owner_id = typeof data.owner_id === "string" && data.owner_id ? data.owner_id : sessionUser.id;
    const candidateName = normalizeCandidateName(data) || "Draft candidate";
    const status = data.availability || "Draft";

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { error: rErr } = await client.from("ats_records").insert({
        id: candidateId, module: moduleName, name: candidateName, detail: candidateDetail(data),
        email: data.email || null, status, owner: sessionUser.name, created_by: sessionUser.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create candidate record.");
      const candRow = {
        record_id: candidateId, version: 1, is_draft: draft, updated_by: sessionUser.id,
        consent_date: data.consent_given ? new Date().toISOString() : null,
      };
      for (const key of candidateFields) {
        if (data[key] !== undefined) candRow[key] = sanitizeCandidateField(key, data[key]);
      }
      const { error: cErr } = await client.from("ats_candidates").insert(candRow);
      throwIfDataError(cErr, "Failed to create candidate details.");
      for (const [section, def] of Object.entries(repeatDefinitions)) {
        await replaceChildRowsAmplify(def.table, "candidate_id", candidateId, repeats[section], (row) => {
          const out = {};
          for (const f of def.fields) out[f] = sanitizeCandidateField(f, row[f] ?? null);
          return out;
        });
      }
      await logActivityAmplify({ recordId: candidateId, module: moduleName, action: "created", actorId: sessionUser.id, actorName: sessionUser.name, changes: { is_draft: { from: null, to: draft } } });
      return res.status(201).json(await readCandidateAmplify(candidateId));
    }
    const saved = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateLookups(connection, data, repeats, null, true);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const companyColumns = candidateFields.filter((key) => data[key] !== undefined);
      const activityChanges = Object.fromEntries([
        ...Object.entries(data).filter(([key]) => candidateFields.includes(key)).map(([key, value]) => [key, { from: null, to: key === "resume_file" ? value?.name ?? null : value }]),
        ["email", { from: null, to: data.email ?? null }],
        ["is_draft", { from: null, to: draft }],
      ]);
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, email, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [candidateId, moduleName, candidateName, candidateDetail(data), data.email || null, status, sessionUser.name, sessionUser.id],
      );
      const consentDate = data.consent_given ? new Date() : null;
      const insertColumns = ["record_id", ...companyColumns, "version", "is_draft", "updated_by", "consent_date"];
      const insertValues = [candidateId, ...companyColumns.map((key) => databaseValue(key, data[key])), 1, draft, sessionUser.id, consentDate];
      await connection.execute(
        `INSERT INTO ats_candidates (${insertColumns.map((key) => `\`${key}\``).join(", ")}) VALUES (${insertColumns.map(() => "?").join(", ")})`,
        insertValues,
      );
      await saveRepeats(connection, candidateId, repeats);
      await persistCustomFields(connection, candidateId, dynamicCheck.customFields);
      await insertRecordActivity(connection, { recordId: candidateId, module: moduleName, action: "created", actorId: sessionUser.id, actorName: sessionUser.name, changes: activityChanges });
      return { created: true };
    });
    if (saved.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: saved.referenceErrors });
    return res.status(201).json(await readCandidate(pool, candidateId));
  });

  router.patch("/:id", async (req, res) => {
    const body = req.body ?? {};
    const data = isObject(body.data) ? { ...body.data } : {};
    const draft = body.draft === true;
    const { errors, repeats } = validateCandidate(data, body.repeats, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const sessionUser = req.session.user;
    const formConfig = await loadFormConfigAny(pool, moduleName);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_candidates").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Candidate record not found." });
      if (Number(body.version) !== Number(existing.version)) return res.status(409).json({ message: "This record changed since it was opened. Reload it before saving." });
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: body.custom_fields, previousData: { ...existing, email: parent?.email }, previousCustomFields: parent?.custom_fields ?? {}, userRole: sessionUser.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: sessionUser.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const patch = {
        owner_id: data.owner_id || existing.owner_id,
        version: Number(existing.version) + 1,
        is_draft: draft,
        updated_by: sessionUser.id,
        consent_date: data.consent_given && !existing.consent_date ? new Date().toISOString() : existing.consent_date,
      };
      for (const key of candidateFields) {
        if (key !== "owner_id" && data[key] !== undefined) patch[key] = sanitizeCandidateField(key, data[key]);
      }
      const { error: uErr } = await client.from("ats_candidates").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update candidate.");
      await client.from("ats_records").update({
        name: normalizeCandidateName(data) || "Draft candidate",
        detail: candidateDetail(data),
        email: data.email || null,
        status: data.availability || "Draft",
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      for (const [section, def] of Object.entries(repeatDefinitions)) {
        await replaceChildRowsAmplify(def.table, "candidate_id", req.params.id, repeats[section], (row) => {
          const out = {};
          for (const f of def.fields) out[f] = sanitizeCandidateField(f, row[f] ?? null);
          return out;
        });
      }
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: sessionUser.id, actorName: sessionUser.name, changes: { is_draft: { from: Boolean(existing.is_draft), to: draft } } });
      return res.json(await readCandidateAmplify(req.params.id));
    }
    const saved = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute(
        "SELECT c.*, r.email, r.custom_fields FROM ats_candidates c JOIN ats_records r ON r.id = c.record_id WHERE c.record_id = ? LIMIT 1 FOR UPDATE",
        [req.params.id],
      );
      if (!rows.length) return { missing: true };
      const existing = rows[0];
      if (Number(body.version) !== existing.version) return { conflict: true };
      const previousCustom = parseCustomFields(existing.custom_fields);
      const permitted = applyFieldPermissions({
        config: formConfig,
        data,
        customFields: body.custom_fields,
        previousData: existing,
        previousCustomFields: previousCustom,
        userRole: sessionUser.role,
      });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({
        config: formConfig,
        data,
        customFields: permitted.customFields,
        userRole: sessionUser.role,
        draft,
      });
      if (Object.keys(dynamicCheck.errors).length) return { referenceErrors: dynamicCheck.errors };
      const referenceErrors = await validateLookups(connection, data, repeats, req.params.id, false);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const existingRepeats = await readRepeats(connection, req.params.id);
      const columns = candidateFields.filter((key) => key !== "owner_id" && data[key] !== undefined);
      const changes = {};
      if ((existing.email ?? null) !== (data.email ?? null)) {
        changes.email = { from: existing.email ?? null, to: data.email ?? null };
      }
      for (const key of columns) {
        let previous = existing[key] ?? null;
        let next = data[key] ?? null;
        if (jsonFields.has(key)) {
          if (typeof previous === "string") previous = JSON.parse(previous);
          if (typeof next === "string") next = JSON.parse(next);
        }
        const previousValue = key === "resume_file" ? previous?.name ?? null : previous;
        const nextValue = key === "resume_file" ? next?.name ?? null : next;
        if (JSON.stringify(previous) !== JSON.stringify(next)) changes[key] = { from: previousValue, to: nextValue };
      }
      for (const section of Object.keys(repeatDefinitions)) {
        if (JSON.stringify(existingRepeats[section]) !== JSON.stringify(repeats[section])) {
          changes[`repeats.${section}`] = { from: existingRepeats[section], to: repeats[section] };
        }
      }
      if (Boolean(existing.is_draft) !== draft) changes.is_draft = { from: Boolean(existing.is_draft), to: draft };
      const ownerId = data.owner_id || existing.owner_id;
      const assignments = [...columns.map((key) => `\`${key}\` = ?`), "owner_id = ?", "version = version + 1", "is_draft = ?", "updated_by = ?"];
      await connection.execute(
        `UPDATE ats_candidates SET ${assignments.join(", ")}, consent_date = CASE WHEN ? = TRUE AND consent_date IS NULL THEN CURRENT_TIMESTAMP(3) ELSE consent_date END WHERE record_id = ?`,
        [...columns.map((key) => databaseValue(key, data[key])), ownerId, draft, sessionUser.id, Boolean(data.consent_given), req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, email = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [normalizeCandidateName(data) || "Draft candidate", candidateDetail(data), data.email || null, data.availability || "Draft", req.params.id],
      );
      await saveRepeats(connection, req.params.id, repeats);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      if (Object.keys(changes).length) {
        await insertRecordActivity(connection, { recordId: req.params.id, module: moduleName, action: "updated", actorId: sessionUser.id, actorName: sessionUser.name, changes });
      }
      return { updated: true };
    });
    if (saved.missing) return res.status(404).json({ message: "Candidate record not found." });
    if (saved.conflict) return res.status(409).json({ message: "This candidate changed since it was opened. Reload it before saving." });
    if (saved.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: saved.referenceErrors });
    return res.json(await readCandidate(pool, req.params.id));
  });

  return router;
}
