import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, listWorkspaceUsersAmplify, loadFormConfigAny, logActivityAmplify, readChildRowsAmplify, replaceChildRowsAmplify, throwIfDataError } from "../lib/amplify-crud.js";

async function readRequirementAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: reqRow, error } = await client.from("ats_requirements").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load requirement.");
  if (!reqRow) return null;
  const [parent, recruiters] = await Promise.all([
    fetchParentRecordAmplify(id),
    readChildRowsAmplify("ats_requirement_recruiters", "requirement_id", id),
  ]);
  return {
    ...reqRow,
    id: parent?.id ?? id,
    module: parent?.module ?? moduleName,
    name: parent?.name ?? reqRow.title ?? "",
    detail: parent?.detail ?? "",
    status: reqRow.status ?? parent?.status ?? "Draft",
    owner: parent?.owner ?? "",
    updated: parent?.updated_at ?? reqRow.updated_at,
    custom_fields: parent?.custom_fields ?? {},
    version: Number(reqRow.version ?? 1),
    is_draft: Boolean(reqRow.is_draft),
    recruiters: recruiters.map(({ requirement_id, position, ...rest }) => ({ ...rest, credit_pct: Number(rest.credit_pct) })),
  };
}

const moduleName = "Requirements";
const fields = [
  "client_id", "end_client_id", "vendor_id", "contact_id", "client_ref", "source", "received_on",
  "title", "domain", "jd_html", "jd_file", "must_skills", "nice_skills", "min_exp", "max_exp",
  "education", "certifications", "city", "state", "work_mode", "local_only", "engagement_types",
  "duration_months", "extension_possible", "start_date", "openings", "priority", "deadline_at",
  "max_submissions", "bill_rate_min", "bill_rate_max", "pay_rate_cap", "salary_min", "salary_max",
  "ot_rate", "visa_allowed", "clearance", "interview_rounds", "interview_mode", "bg_check",
  "drug_test", "owner_id", "status",
];
const jsonFields = new Set(["jd_file", "must_skills", "nice_skills", "certifications", "engagement_types", "visa_allowed"]);
const dateFields = new Set(["received_on", "start_date"]);
const numericFields = new Set([
  "min_exp", "max_exp", "duration_months", "openings", "max_submissions", "bill_rate_min",
  "bill_rate_max", "pay_rate_cap", "salary_min", "salary_max", "ot_rate", "interview_rounds",
]);
const textLimits = {
  client_ref: 100, source: 32, title: 200, domain: 150, education: 200, city: 100, state: 100,
  work_mode: 32, priority: 16, clearance: 100, interview_mode: 32,
};
const allowed = {
  source: ["Email", "VMS", "Portal", "Call"],
  work_mode: ["Remote", "Hybrid", "Onsite"],
  priority: ["Low", "Medium", "High", "Urgent"],
  engagement_types: ["W2", "C2C", "C2H", "FTE"],
  status: ["Draft", "Active", "On Hold", "Filled", "Closed", "Lost"],
};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

function databaseValue(key, value) {
  if (jsonFields.has(key)) return value === undefined || value === null || value === "" ? null : JSON.stringify(value);
  if ((dateFields.has(key) || key === "deadline_at") && value === "") return null;
  return value === undefined ? null : value;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateRequirement(data, recruiters, draft) {
  const errors = {};
  const required = ["client_id", "title", "work_mode", "engagement_types", "openings", "owner_id", "status"];
  if (!draft) {
    for (const key of required) {
      const value = data[key];
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        errors[key] = "This field is required.";
      }
    }
  }
  for (const [key, maximum] of Object.entries(textLimits)) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    }
    if (typeof value === "string") data[key] = value.trim();
  }
  for (const [key, maximum] of [
    ["jd_html", 500_000], ["clearance", 100], ["interview_mode", 32], ["owner_id", 255],
  ]) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    }
    if (typeof value === "string") data[key] = value.trim();
  }
  for (const [key, values] of Object.entries(allowed)) {
    if (data[key] === undefined || data[key] === null) continue;
    if (key === "engagement_types") {
      if (!Array.isArray(data[key]) || data[key].some((value) => !values.includes(value))) {
        errors[key] = "Choose valid engagement types.";
      }
    } else if (typeof data[key] !== "string" || !values.includes(data[key])) {
      errors[key] = `Choose a valid ${key.replaceAll("_", " ")}.`;
    }
  }
  for (const key of ["must_skills", "nice_skills", "certifications", "visa_allowed"]) {
    if (data[key] !== undefined && data[key] !== null
      && (!Array.isArray(data[key]) || data[key].some((value) => typeof value !== "string" || value.length > 150))) {
      errors[key] = "Choose a valid list of values.";
    }
  }
  for (const key of ["local_only", "extension_possible", "bg_check", "drug_test"]) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== "boolean") {
      errors[key] = "Choose yes or no.";
    }
  }
  for (const key of dateFields) {
    if (data[key] && !validDate(data[key])) errors[key] = "Enter a valid date.";
  }
  if (data.deadline_at) {
    const parsed = new Date(data.deadline_at);
    if (typeof data.deadline_at !== "string" || Number.isNaN(parsed.getTime())) errors.deadline_at = "Enter a valid deadline.";
    else data.deadline_at = parsed.toISOString().slice(0, 23).replace("T", " ");
  }
  for (const key of numericFields) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    const isCount = ["duration_months", "openings", "max_submissions", "interview_rounds"].includes(key);
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (isCount && !Number.isInteger(value))) {
      errors[key] = "Enter a valid non-negative number.";
    }
  }
  for (const key of ["min_exp", "max_exp"]) {
    if (data[key] != null && data[key] > 50) errors[key] = "Experience cannot exceed 50 years.";
  }
  for (const key of ["bill_rate_min", "bill_rate_max", "pay_rate_cap", "ot_rate"]) {
    if (data[key] != null && data[key] > 99_999_999.99) errors[key] = "Enter a valid rate.";
  }
  for (const key of ["salary_min", "salary_max"]) {
    if (data[key] != null && data[key] > 9_999_999_999.99) errors[key] = "Enter a valid salary.";
  }
  for (const [key, maximum] of [["duration_months", 1200], ["openings", 10000], ["max_submissions", 65535]]) {
    if (data[key] != null && data[key] > maximum) errors[key] = `The ${key.replaceAll("_", " ")} value is too large.`;
  }
  if (data.openings !== undefined && data.openings !== null && data.openings !== "" && data.openings < 1) {
    errors.openings = "At least one opening is required.";
  }
  if (data.interview_rounds !== undefined && data.interview_rounds !== null && data.interview_rounds > 20) {
    errors.interview_rounds = "Interview rounds cannot exceed 20.";
  }
  if (data.min_exp != null && data.max_exp != null && data.min_exp > data.max_exp) errors.max_exp = "Maximum experience must be at least the minimum.";
  if (data.bill_rate_min != null && data.bill_rate_max != null && data.bill_rate_min > data.bill_rate_max) {
    errors.bill_rate_max = "Maximum bill rate must be at least the minimum.";
  }
  if (data.salary_min != null && data.salary_max != null && data.salary_min > data.salary_max) {
    errors.salary_max = "Maximum salary must be at least the minimum.";
  }
  if (!Array.isArray(recruiters)) {
    errors.recruiters = "Recruiters must be a list.";
    return { errors, recruiters: [] };
  }
  const normalizedRecruiters = recruiters.map((row, index) => {
    if (!isObject(row)) {
      errors[`recruiters.${index}`] = "Enter a valid recruiter assignment.";
      return null;
    }
    const normalized = {
      user_id: typeof row.user_id === "string" ? row.user_id.trim() : "",
      role: typeof row.role === "string" ? row.role.trim() : "",
      credit_pct: row.credit_pct,
    };
    if (!normalized.user_id) errors[`recruiters.${index}.user_id`] = "Choose a recruiter.";
    if (!normalized.role || normalized.role.length > 80) errors[`recruiters.${index}.role`] = "Enter a recruiter role.";
    if (typeof normalized.credit_pct !== "number" || normalized.credit_pct < 0 || normalized.credit_pct > 100) {
      errors[`recruiters.${index}.credit_pct`] = "Credit must be between 0 and 100.";
    }
    return normalized;
  }).filter(Boolean);
  if (new Set(normalizedRecruiters.map((row) => row.user_id)).size !== normalizedRecruiters.length) {
    errors.recruiters = "A recruiter can only be assigned once.";
  }
  const creditTotal = Math.round(normalizedRecruiters.reduce((sum, row) => sum + (Number(row.credit_pct) || 0), 0) * 100) / 100;
  if (normalizedRecruiters.length && creditTotal !== 100) {
    errors.recruiters = "Recruiter credit totals must equal 100%.";
  }
  return { errors, recruiters: normalizedRecruiters };
}

async function validateReferences(connection, data, recruiters, recordId, activeOnly) {
  const errors = {};
  const companyLookups = [
    ["client_id", "client"], ["end_client_id", "client"], ["vendor_id", "vendor"],
  ];
  for (const [field, entityType] of companyLookups) {
    if (!data[field]) continue;
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_companies WHERE record_id = ? AND entity_type = ? AND is_draft = FALSE LIMIT 1",
      [data[field], entityType],
    );
    if (!rows.length) errors[field] = `Choose an active ${entityType}.`;
  }
  if (data.contact_id && data.client_id) {
    const [rows] = await connection.execute(
      "SELECT id FROM ats_company_contacts WHERE id = ? AND company_id = ? LIMIT 1",
      [data.contact_id, data.client_id],
    );
    if (!rows.length) errors.contact_id = "Choose a contact belonging to the selected client.";
  } else if (data.contact_id) {
    errors.contact_id = "Select a client before choosing its contact.";
  }
  if (data.owner_id) {
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.owner_id]);
    if (!rows.length) errors.owner_id = "Choose an existing workspace user.";
  }
  for (const [index, recruiter] of recruiters.entries()) {
    if (!recruiter.user_id) continue;
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [recruiter.user_id]);
    if (!rows.length) errors[`recruiters.${index}.user_id`] = "Choose an existing workspace user.";
  }
  if (data.jd_file?.id) {
    const [rows] = await connection.execute("SELECT id FROM ats_uploads WHERE id = ? LIMIT 1", [data.jd_file.id]);
    if (!rows.length) errors.jd_file = "The uploaded job description is no longer available.";
  }
  if (activeOnly && data.client_id) {
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_companies WHERE record_id = ? AND entity_type = 'client' AND is_draft = FALSE LIMIT 1",
      [data.client_id],
    );
    if (!rows.length) errors.client_id = "Only a saved client can be assigned to a requirement.";
  }
  return errors;
}

async function readRequirement(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.email, r.status AS record_status, r.owner,
      r.created_by, r.custom_fields, r.created_at AS record_created_at, r.updated_at AS updated,
      q.*, COALESCE(u.name, q.updated_by) AS updated_by,
      client.name AS client_name, end_client.name AS end_client_name, vendor.name AS vendor_name
     FROM ats_records r JOIN ats_requirements q ON q.record_id = r.id
     LEFT JOIN ats_companies client_profile ON client_profile.record_id = q.client_id
     LEFT JOIN ats_records client ON client.id = client_profile.record_id
     LEFT JOIN ats_companies end_profile ON end_profile.record_id = q.end_client_id
     LEFT JOIN ats_records end_client ON end_client.id = end_profile.record_id
     LEFT JOIN ats_companies vendor_profile ON vendor_profile.record_id = q.vendor_id
     LEFT JOIN ats_records vendor ON vendor.id = vendor_profile.record_id
     LEFT JOIN \`user\` u ON u.id = q.updated_by
     WHERE r.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const requirement = rows[0];
  for (const key of jsonFields) requirement[key] = parseJson(requirement[key]);
  const [recruiters] = await connection.execute(
    "SELECT id, user_id, role, credit_pct, position FROM ats_requirement_recruiters WHERE requirement_id = ? ORDER BY position",
    [id],
  );
  requirement.recruiters = recruiters.map((row) => ({ ...row, credit_pct: Number(row.credit_pct) }));
  requirement.created_at = requirement.record_created_at;
  requirement.status = requirement.record_status;
  requirement.is_draft = Boolean(requirement.is_draft);
  requirement.local_only = Boolean(requirement.local_only);
  requirement.custom_fields = parseCustomFields(requirement.custom_fields);
  requirement.name = requirement.title || requirement.name;
  requirement.detail = [requirement.client_name, requirement.city, requirement.state, requirement.work_mode, `${requirement.openings} opening${requirement.openings === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
  return requirement;
}

async function persistRecruiters(connection, requirementId, recruiters) {
  await connection.execute("DELETE FROM ats_requirement_recruiters WHERE requirement_id = ?", [requirementId]);
  for (const [position, row] of recruiters.entries()) {
    await connection.execute(
      "INSERT INTO ats_requirement_recruiters (id, requirement_id, user_id, role, credit_pct, position) VALUES (?, ?, ?, ?, ?, ?)",
      [randomUUID(), requirementId, row.user_id, row.role, row.credit_pct, position],
    );
  }
}

function requirementFields(data, userId, draft) {
  const values = {
    ...data,
    local_only: data.local_only ?? false,
    openings: data.openings ?? 1,
    priority: data.priority || "Medium",
    owner_id: data.owner_id || userId,
    status: draft ? "Draft" : data.status || "Active",
  };
  return fields.map((key) => [key, databaseValue(key, values[key])]);
}

function summary(data, clientName) {
  return [clientName, data.city, data.state, data.work_mode, `${data.openings ?? 1} opening${data.openings === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
}

export function createRequirementsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Requirements"));

  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: comps }, { data: recs }, users] = await Promise.all([
        client.from("ats_companies").select("record_id, dba, entity_type").eq("is_draft", false).limit(1000),
        client.from("ats_records").select("id, name").eq("module", "Clients & Vendors").order("name", { ascending: true }).limit(1000),
        listWorkspaceUsersAmplify(),
      ]);
      const byId = new Map((comps ?? []).map((c) => [c.record_id, c]));
      const companies = (recs ?? []).filter((r) => byId.has(r.id)).map((r) => ({ id: r.id, name: r.name, dba: byId.get(r.id).dba, entity_type: byId.get(r.id).entity_type }));
      return res.json({ companies, users });
    }
    const [companies] = await pool.execute(
      `SELECT c.record_id AS id, r.name, c.dba, c.entity_type
       FROM ats_companies c JOIN ats_records r ON r.id = c.record_id
       WHERE c.is_draft = FALSE ORDER BY r.name LIMIT 1000`,
    );
    const [users] = await pool.execute("SELECT id, name, email FROM `user` ORDER BY name LIMIT 1000");
    return res.json({ companies, users });
  });

  router.get("/:id", async (req, res) => {
    const requirement = isAmplifyDataApiEnabled() ? await readRequirementAmplify(req.params.id) : await readRequirement(pool, req.params.id);
    if (!requirement) return res.status(404).json({ message: "Requirement not found." });
    return res.json(requirement);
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
    Object.assign(data, permitted.data);
    const dynamicCheck = validateValuesAgainstFormConfig({
      config: formConfig,
      data,
      customFields: permitted.customFields,
      userRole: req.session.user.role,
      draft,
    });
    const { errors, recruiters } = validateRequirement(data, body.recruiters ?? [], draft);
    const mergedErrors = { ...errors, ...dynamicCheck.errors };
    if (Object.keys(mergedErrors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: mergedErrors });

    const sessionUser = req.session.user;
    const id = randomUUID();
    const values = requirementFields(data, sessionUser.id, draft);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const clientRec = data.client_id
        ? await client.from("ats_records").select("name").eq("id", data.client_id).maybeSingle()
        : { data: null };
      const title = data.title?.trim() || "Draft requirement";
      const detail = summary({ ...data, openings: data.openings ?? 1 }, clientRec.data?.name);
      const { error: rErr } = await client.from("ats_records").insert({
        id, module: moduleName, name: title, detail, status: draft ? "Draft" : data.status || "Active",
        owner: sessionUser.name, created_by: sessionUser.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create requirement record.");
      const reqRow = { record_id: id, version: 1, is_draft: draft, updated_by: sessionUser.id };
      for (const [k, v] of values) {
        if (jsonFields?.has?.(k) && typeof v === "string") {
          try { reqRow[k] = JSON.parse(v); } catch { reqRow[k] = v; }
        } else {
          reqRow[k] = v === "" ? null : v;
        }
      }
      const { error: qErr } = await client.from("ats_requirements").insert(reqRow);
      throwIfDataError(qErr, "Failed to create requirement.");
      await replaceChildRowsAmplify("ats_requirement_recruiters", "requirement_id", id, recruiters, (row) => ({
        user_id: row.user_id, role: row.role, credit_pct: row.credit_pct,
      }));
      await logActivityAmplify({ recordId: id, module: moduleName, action: "created", actorId: sessionUser.id, actorName: sessionUser.name, changes: { status: { from: null, to: draft ? "Draft" : data.status || "Active" } } });
      return res.status(201).json(await readRequirementAmplify(id));
    }
    const saved = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateReferences(connection, data, recruiters, null, !draft);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const [clientRows] = data.client_id
        ? await connection.execute("SELECT r.name FROM ats_records r WHERE r.id = ? LIMIT 1", [data.client_id])
        : [[]];
      const title = data.title?.trim() || "Draft requirement";
      const detail = summary({ ...data, openings: data.openings ?? 1 }, clientRows[0]?.name);
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, moduleName, title, detail, draft ? "Draft" : data.status || "Active", sessionUser.name, sessionUser.id],
      );
      const columns = ["record_id", ...values.map(([key]) => key), "version", "is_draft", "updated_by"];
      await connection.execute(
        `INSERT INTO ats_requirements (${columns.map((key) => `\`${key}\``).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        [id, ...values.map(([, value]) => value), 1, draft, sessionUser.id],
      );
      await persistRecruiters(connection, id, recruiters);
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id,
        module: moduleName,
        action: "created",
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        changes: Object.fromEntries([...values, ["is_draft", draft]].map(([key, value]) => [key, { from: null, to: value }])),
      });
      return { created: true };
    });
    if (saved.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: saved.referenceErrors });
    return res.status(201).json(await readRequirement(pool, id));
  });

  router.patch("/:id", async (req, res) => {
    const body = req.body ?? {};
    const data = isObject(body.data) ? { ...body.data } : {};
    const draft = body.draft === true;
    const { errors, recruiters } = validateRequirement(data, body.recruiters ?? [], draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const sessionUser = req.session.user;
    const formConfig = await loadFormConfigAny(pool, moduleName);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_requirements").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Requirement not found." });
      if (Number(body.version) !== Number(existing.version)) return res.status(409).json({ message: "This requirement changed since it was opened. Reload it before saving." });
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: body.custom_fields, previousData: existing, previousCustomFields: parent?.custom_fields ?? {}, userRole: sessionUser.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: sessionUser.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const values = requirementFields(data, sessionUser.id, draft);
      const patch = { version: Number(existing.version) + 1, is_draft: draft, updated_by: sessionUser.id };
      for (const [k, v] of values) {
        if (jsonFields?.has?.(k) && typeof v === "string") {
          try { patch[k] = JSON.parse(v); } catch { patch[k] = v; }
        } else {
          patch[k] = v === "" ? null : v;
        }
      }
      const { error: uErr } = await client.from("ats_requirements").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update requirement.");
      const clientRec = data.client_id
        ? await client.from("ats_records").select("name").eq("id", data.client_id).maybeSingle()
        : { data: null };
      await client.from("ats_records").update({
        name: data.title?.trim() || "Draft requirement",
        detail: summary({ ...data, openings: data.openings ?? 1 }, clientRec.data?.name),
        status: draft ? "Draft" : data.status || "Active",
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      await replaceChildRowsAmplify("ats_requirement_recruiters", "requirement_id", req.params.id, recruiters, (row) => ({
        user_id: row.user_id, role: row.role, credit_pct: row.credit_pct,
      }));
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: sessionUser.id, actorName: sessionUser.name, changes: { status: { from: existing.status, to: draft ? "Draft" : data.status || "Active" } } });
      return res.json(await readRequirementAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute(
        "SELECT q.*, r.custom_fields FROM ats_requirements q JOIN ats_records r ON r.id = q.record_id WHERE q.record_id = ? LIMIT 1 FOR UPDATE",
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
      const referenceErrors = await validateReferences(connection, data, recruiters, req.params.id, !draft);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const values = requirementFields(data, sessionUser.id, draft);
      const [clientRows] = data.client_id
        ? await connection.execute("SELECT r.name FROM ats_records r WHERE r.id = ? LIMIT 1", [data.client_id])
        : [[]];
      const title = data.title?.trim() || "Draft requirement";
      const detail = summary({ ...data, openings: data.openings ?? 1 }, clientRows[0]?.name);
      await connection.execute(
        `UPDATE ats_requirements SET ${values.map(([key]) => `\`${key}\` = ?`).join(", ")}, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [...values.map(([, value]) => value), draft, sessionUser.id, req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, owner = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [title, detail, draft ? "Draft" : data.status || "Active", sessionUser.name, req.params.id],
      );
      await persistRecruiters(connection, req.params.id, recruiters);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: req.params.id,
        module: moduleName,
        action: "updated",
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        changes: Object.fromEntries([...values, ["is_draft", draft]].map(([key, value]) => [
          key,
          { from: existing[key] ?? null, to: value },
        ])),
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Requirement not found." });
    if (result.conflict) return res.status(409).json({ message: "This requirement changed since it was opened. Reload it before saving." });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.json(await readRequirement(pool, req.params.id));
  });

  return router;
}
