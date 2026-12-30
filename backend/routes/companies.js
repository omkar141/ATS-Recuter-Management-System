import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, loadFormConfigAny, logActivityAmplify, readChildRowsAmplify, replaceChildRowsAmplify, throwIfDataError } from "../lib/amplify-crud.js";

function sanitizeCompanyField(key, value) {
  if (value === "" && !["name", "dba", "country"].includes(key)) return null;
  if (value === undefined) return undefined;
  return value;
}

async function readCompanyAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: company, error } = await client.from("ats_companies").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load company.");
  if (!company) return null;
  const parent = await fetchParentRecordAmplify(id);
  const [locations, contacts, contracts] = await Promise.all([
    readChildRowsAmplify("ats_company_locations", "company_id", id),
    readChildRowsAmplify("ats_company_contacts", "company_id", id),
    readChildRowsAmplify("ats_company_contracts", "company_id", id),
  ]);
  return {
    ...company,
    id: parent?.id ?? id,
    module: parent?.module ?? moduleName,
    name: parent?.name ?? "",
    detail: parent?.detail ?? "",
    status: parent?.status ?? "Active",
    owner: parent?.owner ?? "",
    updated: parent?.updated_at ?? company.updated_at,
    custom_fields: parent?.custom_fields ?? {},
    tax_id: maskTaxId(company.tax_id),
    version: Number(company.version ?? 1),
    is_draft: Boolean(company.is_draft),
    repeats: {
      locations: locations.map(({ company_id, position, ...rest }) => rest),
      contacts: contacts.map(({ company_id, position, ...rest }) => ({ ...rest, primary_contact: Boolean(rest.primary_contact) })),
      contracts: contracts.map(({ company_id, position, ...rest }) => rest),
    },
  };
}

const moduleName = "Clients & Vendors";
const companyFields = [
  "dba", "type", "industry", "website", "tax_id", "parent_id", "owner_id", "address",
  "city", "state", "zip", "country", "payment_terms", "billing_email", "vms_name",
  "vms_fee_pct", "allowed_types", "visa_restrictions", "bg_check", "drug_test",
  "interview_process", "submission_format", "submission_limit", "conversion_terms",
  "vendor_type", "w9_file", "coi_file", "coi_expiry", "tier", "skills", "hotlist_opt_in",
];
const repeatDefinitions = {
  locations: {
    table: "ats_company_locations",
    fields: ["address", "city", "state", "zip", "country"],
  },
  contacts: {
    table: "ats_company_contacts",
    fields: ["name", "title", "role", "email", "phone", "extension", "linkedin_url", "primary_contact"],
  },
  contracts: {
    table: "ats_company_contracts",
    fields: ["type", "signed_date", "expiry", "file"],
  },
};
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^\+?[0-9 ().-]{7,24}$/;
const dateFields = new Set(["coi_expiry", "signed_date", "expiry"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateFile(value) {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string";
}

function databaseValue(key, value) {
  if (dateFields.has(key) && value === "") return null;
  if (Array.isArray(value) || isObject(value)) return JSON.stringify(value);
  return value;
}

function maskTaxId(value) {
  return value ? `••••${String(value).slice(-4)}` : null;
}

function validateCompany(payload, entityType, draft) {
  const errors = {};
  for (const key of ["vms_fee_pct", "submission_limit", "tier", "coi_expiry", "website", "billing_email", "parent_id", "owner_id"]) {
    if (payload[key] === "") payload[key] = null;
  }
  for (const key of ["vms_fee_pct", "submission_limit", "tier"]) {
    if (typeof payload[key] === "string" && payload[key].trim() !== "") {
      const parsed = Number(payload[key]);
      if (Number.isFinite(parsed)) payload[key] = parsed;
    }
  }
  const required = entityType === "client"
    ? ["name", "type", "country", "payment_terms", "allowed_types"]
    : ["name", "type", "country", "vendor_type", "tax_id"];
  if (!draft) {
    for (const key of required) {
      const value = payload[key];
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        errors[key] = "This field is required.";
      }
    }
  }

  for (const [key, maximum] of [
    ["name", 200], ["dba", 200], ["industry", 150], ["website", 2048], ["tax_id", 255],
    ["parent_id", 36], ["vms_name", 150], ["address", 255], ["city", 100], ["state", 100],
    ["zip", 20], ["country", 100], ["payment_terms", 32], ["vendor_type", 100], ["type", 100],
    ["interview_process", 5000], ["submission_format", 5000], ["conversion_terms", 5000],
  ]) {
    if (payload[key] !== undefined && payload[key] !== null && (typeof payload[key] !== "string" || payload[key].length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    }
  }
  for (const key of ["name", "dba", "industry", "website", "tax_id", "parent_id", "billing_email", "vms_name", "address", "city", "state", "zip", "country", "payment_terms", "vendor_type", "type", "interview_process", "submission_format", "conversion_terms"]) {
    if (typeof payload[key] === "string") payload[key] = payload[key].trim();
  }

  if (payload.website) {
    try {
      if (typeof payload.website !== "string") throw new Error("Invalid URL");
      const website = new URL(payload.website);
      if (!["http:", "https:"].includes(website.protocol)) errors.website = "Enter a valid web address.";
    } catch {
      errors.website = "Enter a valid web address.";
    }
  }
  for (const key of ["billing_email"]) {
    if (payload[key] && (typeof payload[key] !== "string" || payload[key].length > 254 || !emailPattern.test(payload[key]))) {
      errors[key] = "Enter a valid email address.";
    }
  }
  if (payload.vms_fee_pct !== undefined && payload.vms_fee_pct !== null && (typeof payload.vms_fee_pct !== "number" || payload.vms_fee_pct < 0 || payload.vms_fee_pct > 100)) {
    errors.vms_fee_pct = "Enter a percentage from 0 to 100.";
  }
  if (payload.submission_limit !== undefined && payload.submission_limit !== null && (!Number.isInteger(payload.submission_limit) || payload.submission_limit < 1)) {
    errors.submission_limit = "Enter a whole number greater than zero.";
  }
  if (payload.tier !== undefined && payload.tier !== null && (!Number.isInteger(payload.tier) || payload.tier < 1 || payload.tier > 3)) {
    errors.tier = "Choose a tier from 1 to 3.";
  }
  if (payload.coi_expiry && !validDate(payload.coi_expiry)) errors.coi_expiry = "Enter a valid date.";
  for (const key of ["allowed_types", "visa_restrictions", "skills"]) {
    if (payload[key] !== undefined && payload[key] !== null && (!Array.isArray(payload[key]) || payload[key].some((value) => typeof value !== "string"))) {
      errors[key] = "Choose one or more valid values.";
    }
  }
  for (const key of ["bg_check", "drug_test", "hotlist_opt_in"]) {
    if (payload[key] !== undefined && payload[key] !== null && typeof payload[key] !== "boolean") errors[key] = "Choose yes or no.";
  }
  for (const key of ["w9_file", "coi_file"]) {
    if (payload[key] !== undefined && payload[key] !== null && !validateFile(payload[key])) errors[key] = "Select a valid uploaded file.";
  }
  if (entityType === "vendor" && !draft && !payload.tax_id) errors.tax_id = "EIN is required.";

  const repeats = {};
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    const rows = payload.repeats?.[section] ?? [];
    if (!Array.isArray(rows)) {
      errors[`repeats.${section}`] = "This section must be a list.";
      continue;
    }
    repeats[section] = rows.filter((source) => isObject(source) && definition.fields.some((key) => source[key] !== undefined && source[key] !== null && source[key] !== "")).map((source, index) => {
      const row = isObject(source) ? source : {};
      for (const key of definition.fields) {
        const value = row[key];
        const maximums = {
          locations: { address: 255, city: 100, state: 100, zip: 20, country: 100 },
          contacts: { name: 100, title: 100, role: 100, email: 254, phone: 32, extension: 10, linkedin_url: 2048 },
          contracts: { type: 100 },
        };
        const maximum = maximums[section][key];
        if (value !== undefined && value !== null && maximum && (typeof value !== "string" || value.length > maximum)) {
          errors[`repeats.${section}.${index}.${key}`] = `Must be text no longer than ${maximum} characters.`;
        }
        if (section === "contacts" && !draft && ["name", "email"].includes(key) && (typeof value !== "string" || !value.trim())) {
          errors[`repeats.${section}.${index}.${key}`] = "This field is required.";
        }
        if (section === "contracts" && (!draft || value) && ["type", "file"].includes(key) && (key === "type" ? typeof value !== "string" || !value.trim() : !validateFile(value))) {
          errors[`repeats.${section}.${index}.${key}`] = "This field is required.";
        }
        if (key === "email" && value && (typeof value !== "string" || value.length > 254 || !emailPattern.test(value))) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid email address.";
        }
        if (key === "phone" && value && (typeof value !== "string" || !phonePattern.test(value))) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid phone number.";
        }
        if (key === "linkedin_url" && value) {
          try {
            if (typeof value !== "string" || new URL(value).protocol !== "https:") errors[`repeats.${section}.${index}.${key}`] = "Enter a valid LinkedIn URL.";
          } catch {
            errors[`repeats.${section}.${index}.${key}`] = "Enter a valid LinkedIn URL.";
          }
        }
        if (key === "linkedin_url" && typeof value === "string" && value.length > 2048) {
          errors[`repeats.${section}.${index}.${key}`] = "LinkedIn URL is too long.";
        }
        if (["signed_date", "expiry"].includes(key) && value && !validDate(value)) {
          errors[`repeats.${section}.${index}.${key}`] = "Enter a valid date.";
        }
        if (key === "primary_contact" && value !== undefined && value !== null && typeof value !== "boolean") {
          errors[`repeats.${section}.${index}.${key}`] = "Choose yes or no.";
        }
      }
      return Object.fromEntries(definition.fields.map((key) => [key, row[key] ?? null]));
    });
  }

  return { errors, repeats };
}

async function validateCompanyReferences(connection, payload, repeats, recordId, activeOnly) {
  const errors = {};
  const lookupFields = [
    ["type", "company_type"],
    ["vendor_type", "vendor_type"],
    ["payment_terms", "payment_terms"],
    ["country", "country"],
    ["state", "us_state"],
    ["status", "company_status"],
    ["tier", "tier"],
    ["allowed_types", "engagement_type"],
    ["visa_restrictions", "visa_type"],
    ["skills", "skills"],
  ];
  for (const [field, key] of lookupFields) {
    const raw = payload[field];
    const values = (Array.isArray(raw) ? raw : [raw])
      .filter((value) => value !== undefined && value !== null && value !== "")
      .map((value) => key === "tier" ? String(value) : value);
    if (values.length === 0) continue;
    const uniqueValues = [...new Set(values)];
    const placeholders = uniqueValues.map(() => "?").join(", ");
    const [rows] = await connection.execute(
      `SELECT value FROM ats_master_data WHERE list_key = ? AND value IN (${placeholders})${activeOnly ? " AND is_active = TRUE" : ""}`,
      [key, ...uniqueValues],
    );
    const allowed = new Set(rows.map((row) => row.value));
    const invalid = uniqueValues.filter((value) => !allowed.has(value));
    if (invalid.length > 0) errors[field] = `Choose an available ${field.replaceAll("_", " ")} value.`;
  }

  for (const [index, contract] of repeats.contracts.entries()) {
    if (!contract.type) continue;
    const [rows] = await connection.execute(
      `SELECT value FROM ats_master_data WHERE list_key = 'contract_type' AND value = ?${activeOnly ? " AND is_active = TRUE" : ""} LIMIT 1`,
      [contract.type],
    );
    if (rows.length === 0) errors[`repeats.contracts.${index}.type`] = "Choose an available contract type.";
  }

  if (payload.owner_id) {
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [payload.owner_id]);
    if (rows.length === 0) errors.owner_id = "Choose an existing workspace user as owner.";
  }

  if (payload.parent_id) {
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_companies WHERE record_id = ? AND record_id <> ? LIMIT 1",
      [payload.parent_id, recordId ?? ""],
    );
    if (rows.length === 0) errors.parent_id = "Choose an existing parent company.";
  }

  const fileFields = [
    ["w9_file", payload.w9_file],
    ["coi_file", payload.coi_file],
    ...repeats.contracts.map((contract, index) => [`repeats.contracts.${index}.file`, contract.file]),
  ];
  for (const [field, file] of fileFields) {
    if (!file || typeof file.id !== "string") continue;
    const [rows] = await connection.execute("SELECT id FROM ats_uploads WHERE id = ? LIMIT 1", [file.id]);
    if (rows.length === 0) errors[field] = "This uploaded file is no longer available.";
  }
  return errors;
}

function redactCompany(row) {
  const taxId = row.tax_id;
  return {
    ...row,
    tax_id: maskTaxId(taxId),
    tax_id_configured: Boolean(taxId),
    w9_file: typeof row.w9_file === "string" ? JSON.parse(row.w9_file) : row.w9_file,
    coi_file: typeof row.coi_file === "string" ? JSON.parse(row.coi_file) : row.coi_file,
    allowed_types: typeof row.allowed_types === "string" ? JSON.parse(row.allowed_types) : row.allowed_types,
    visa_restrictions: typeof row.visa_restrictions === "string" ? JSON.parse(row.visa_restrictions) : row.visa_restrictions,
    skills: typeof row.skills === "string" ? JSON.parse(row.skills) : row.skills,
  };
}

async function readRepeats(connection, companyId) {
  const result = {};
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    const [rows] = await connection.execute(
      `SELECT * FROM ${definition.table} WHERE company_id = ? ORDER BY position`,
      [companyId],
    );
    result[section] = rows.map((row) => {
      return {
        id: row.id,
        ...Object.fromEntries(definition.fields.map((key) => {
        const value = row[key];
        if (key === "file") return [key, typeof value === "string" ? JSON.parse(value) : value];
        if (key === "primary_contact") return [key, Boolean(value)];
        return [key, value];
        })),
      };
    });
  }
  return result;
}

async function saveRepeats(connection, companyId, repeats) {
  for (const [section, definition] of Object.entries(repeatDefinitions)) {
    await connection.execute(`DELETE FROM ${definition.table} WHERE company_id = ?`, [companyId]);
    for (const [position, row] of repeats[section].entries()) {
      const columns = ["id", "company_id", ...definition.fields, "position"];
      const values = [
        randomUUID(),
        companyId,
        ...definition.fields.map((key) => databaseValue(key, row[key])),
        position,
      ];
      await connection.execute(
        `INSERT INTO ${definition.table} (${columns.map((column) => `\`${column}\``).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        values,
      );
    }
  }
}

async function readCompany(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.email, r.status, r.owner, r.created_by, r.custom_fields, r.created_at, r.updated_at AS updated,
      c.entity_type, c.dba, c.type, c.industry, c.website, c.tax_id, c.parent_id, c.owner_id, c.address, c.city,
      c.state, c.zip, c.country, c.payment_terms, c.billing_email, c.vms_name, c.vms_fee_pct, c.allowed_types,
      c.visa_restrictions, c.bg_check, c.drug_test, c.interview_process, c.submission_format, c.submission_limit,
      c.conversion_terms, c.vendor_type, c.w9_file, c.coi_file, c.coi_expiry, c.tier, c.skills, c.hotlist_opt_in,
      c.version, c.is_draft, COALESCE(updater.name, c.updated_by) AS updated_by, c.updated_at AS profile_updated_at,
      COALESCE(creator.name, r.created_by) AS created_by
    FROM ats_records r JOIN ats_companies c ON c.record_id = r.id
    LEFT JOIN \`user\` creator ON creator.id = r.created_by
    LEFT JOIN \`user\` updater ON updater.id = c.updated_by
    WHERE r.id = ? LIMIT 1`,
    [id],
  );
  if (rows.length === 0) return null;
  const record = redactCompany(rows[0]);
  record.custom_fields = parseCustomFields(rows[0].custom_fields);
  record.repeats = await readRepeats(connection, id);
  return record;
}

function mainDetail(payload) {
  return [payload.dba, payload.industry, payload.city, payload.state, payload.country].filter(Boolean).join(" · ");
}

export function createCompaniesRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Clients & Vendors"));

  router.get("/", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: companies, error: cErr }, { data: records, error: rErr }] = await Promise.all([
        client.from("ats_companies").select("record_id, dba, entity_type").limit(1000),
        client.from("ats_records").select("id, name").eq("module", moduleName).order("name", { ascending: true }).limit(1000),
      ]);
      throwIfDataError(cErr || rErr, "Failed to load companies.");
      const byId = new Map((companies ?? []).map((c) => [c.record_id, c]));
      const rows = (records ?? [])
        .filter((r) => byId.has(r.id))
        .map((r) => ({ id: r.id, name: r.name, dba: byId.get(r.id).dba, entity_type: byId.get(r.id).entity_type }));
      return res.json(rows);
    }
    const [rows] = await pool.execute(
      `SELECT r.id, r.name, c.dba, c.entity_type FROM ats_records r
       JOIN ats_companies c ON c.record_id = r.id ORDER BY r.name LIMIT 1000`,
    );
    return res.json(rows);
  });

  router.get("/:id", async (req, res) => {
    const record = isAmplifyDataApiEnabled() ? await readCompanyAmplify(req.params.id) : await readCompany(pool, req.params.id);
    if (!record) return res.status(404).json({ message: "Company record not found." });
    return res.json(record);
  });

  router.post("/", async (req, res) => {
    const body = req.body ?? {};
    const entityType = body.entity_type;
    if (!["client", "vendor"].includes(entityType)) {
      return res.status(400).json({ message: "Choose Client or Vendor.", fieldErrors: { entity_type: "Choose Client or Vendor." } });
    }
    const payload = isObject(body.data) ? { ...body.data, repeats: body.repeats ?? {} } : {};
    const draft = body.draft === true;
    const formConfig = await loadFormConfigAny(pool, moduleName);
    const permitted = applyFieldPermissions({
      config: formConfig,
      data: payload,
      customFields: body.custom_fields,
      userRole: req.session.user.role,
    });
    Object.assign(payload, permitted.data);
    const dynamicCheck = validateValuesAgainstFormConfig({
      config: formConfig,
      data: payload,
      customFields: permitted.customFields,
      userRole: req.session.user.role,
      draft,
    });
    const { errors, repeats } = validateCompany(payload, entityType, draft);
    const mergedErrors = { ...errors, ...dynamicCheck.errors };
    if (Object.keys(mergedErrors).length > 0) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: mergedErrors });

    const sessionUser = req.session.user;
    const ownerId = typeof payload.owner_id === "string" && payload.owner_id ? payload.owner_id : sessionUser.id;
    const id = randomUUID();
    const defaultStatus = entityType === "client" ? "Prospect" : "Active";
    const status = typeof payload.status === "string" && payload.status ? payload.status : defaultStatus;
    payload.owner_id = ownerId;
    payload.country ??= "";
    const columns = companyFields.filter((key) => payload[key] !== undefined);
    const activityChanges = Object.fromEntries([
      ...Object.entries(payload).filter(([key]) => companyFields.includes(key)).map(([key, value]) => [key, { from: null, to: key === "tax_id" ? maskTaxId(value) : value }]),
      ["entity_type", { from: null, to: entityType }],
      ["is_draft", { from: null, to: draft }],
    ]);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { error: rErr } = await client.from("ats_records").insert({
        id, module: moduleName, name: payload.name?.trim() || "Draft company", detail: mainDetail(payload),
        status, owner: sessionUser.name, created_by: sessionUser.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create company record.");
      const companyRow = { record_id: id, entity_type: entityType, version: 1, is_draft: draft, updated_by: sessionUser.id };
      for (const key of columns) companyRow[key] = sanitizeCompanyField(key, payload[key]);
      const { error: cErr } = await client.from("ats_companies").insert(companyRow);
      throwIfDataError(cErr, "Failed to create company details.");
      for (const [section, def] of Object.entries(repeatDefinitions)) {
        await replaceChildRowsAmplify(def.table, "company_id", id, repeats[section], (row) => {
          const out = {};
          for (const f of def.fields) out[f] = sanitizeCompanyField(f, row[f] ?? (f === "primary_contact" ? false : null));
          return out;
        });
      }
      await logActivityAmplify({ recordId: id, module: moduleName, action: "created", actorId: sessionUser.id, actorName: sessionUser.name, changes: activityChanges });
      return res.status(201).json(await readCompanyAmplify(id));
    }
    const saved = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateCompanyReferences(connection, payload, repeats, null, true);
      if (Object.keys(referenceErrors).length > 0) return { referenceErrors };
      await connection.execute(
        "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [id, moduleName, payload.name?.trim() || "Draft company", mainDetail(payload), status, sessionUser.name, sessionUser.id],
      );
      await connection.execute(
        `INSERT INTO ats_companies (record_id, entity_type, version, is_draft, updated_by${columns.length ? `, ${columns.map((key) => `\`${key}\``).join(", ")}` : ""})
         VALUES (?, ?, 1, ?, ?${columns.map(() => ", ?").join("")})`,
        [id, entityType, draft, sessionUser.id, ...columns.map((key) => databaseValue(key, payload[key]))],
      );
      await saveRepeats(connection, id, repeats);
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id,
        module: moduleName,
        action: "created",
        actorId: sessionUser.id,
        actorName: sessionUser.name,
        changes: activityChanges,
      });
      return { created: true };
    });
    if (saved.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: saved.referenceErrors });

    const record = await readCompany(pool, id);
    return res.status(201).json(record);
  });

  router.patch("/:id", async (req, res) => {
    const body = req.body ?? {};
    const entityType = body.entity_type;
    if (!["client", "vendor"].includes(entityType)) return res.status(400).json({ message: "Choose Client or Vendor." });
    const payload = isObject(body.data) ? { ...body.data, repeats: body.repeats ?? {} } : {};
    const draft = body.draft === true;
    const { errors, repeats } = validateCompany(payload, entityType, draft);
    if (Object.keys(errors).length > 0) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });

    const sessionUser = req.session.user;
    const formConfig = await loadFormConfigAny(pool, moduleName);

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_companies").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Company record not found." });
      if (Number(body.version) !== Number(existing.version)) return res.status(409).json({ message: "This record changed since it was opened. Reload it before saving." });
      if (existing.entity_type !== entityType) return res.status(400).json({ message: "A company record cannot change between Client and Vendor." });
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data: payload, customFields: body.custom_fields, previousData: existing, previousCustomFields: parent?.custom_fields ?? {}, userRole: sessionUser.role });
      Object.assign(payload, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data: payload, customFields: permitted.customFields, userRole: sessionUser.role, draft });
      if (Object.keys(dynamicCheck.errors).length > 0) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const ownerId = typeof payload.owner_id === "string" && payload.owner_id ? payload.owner_id : existing.owner_id;
      if (payload.tax_id === `••••${String(existing.tax_id ?? "").slice(-4)}`) payload.tax_id = existing.tax_id;
      const patch = { owner_id: ownerId, version: Number(existing.version) + 1, updated_by: sessionUser.id, is_draft: draft };
      for (const key of companyFields) {
        if (key !== "owner_id" && payload[key] !== undefined) patch[key] = sanitizeCompanyField(key, payload[key]);
      }
      const { error: uErr } = await client.from("ats_companies").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update company.");
      await client.from("ats_records").update({
        name: payload.name?.trim() || "Draft company",
        detail: mainDetail(payload),
        status: payload.status || parent?.status || "Active",
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      for (const [section, def] of Object.entries(repeatDefinitions)) {
        await replaceChildRowsAmplify(def.table, "company_id", req.params.id, repeats[section], (row) => {
          const out = {};
          for (const f of def.fields) out[f] = sanitizeCompanyField(f, row[f] ?? (f === "primary_contact" ? false : null));
          return out;
        });
      }
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: sessionUser.id, actorName: sessionUser.name, changes: { is_draft: { from: Boolean(existing.is_draft), to: draft } } });
      return res.json(await readCompanyAmplify(req.params.id));
    }
    const saved = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute(
        "SELECT c.*, r.custom_fields FROM ats_companies c JOIN ats_records r ON r.id = c.record_id WHERE c.record_id = ? LIMIT 1 FOR UPDATE",
        [req.params.id],
      );
      if (rows.length === 0) return { missing: true };
      const existing = rows[0];
      if (Number(body.version) !== existing.version) return { conflict: true };
      if (existing.entity_type !== entityType) return { invalidType: true };
      const previousCustom = parseCustomFields(existing.custom_fields);
      const permitted = applyFieldPermissions({
        config: formConfig,
        data: payload,
        customFields: body.custom_fields,
        previousData: existing,
        previousCustomFields: previousCustom,
        userRole: sessionUser.role,
      });
      Object.assign(payload, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({
        config: formConfig,
        data: payload,
        customFields: permitted.customFields,
        userRole: sessionUser.role,
        draft,
      });
      if (Object.keys(dynamicCheck.errors).length > 0) return { referenceErrors: dynamicCheck.errors };
      const referenceErrors = await validateCompanyReferences(connection, payload, repeats, req.params.id, false);
      if (Object.keys(referenceErrors).length > 0) return { referenceErrors };

      const ownerId = typeof payload.owner_id === "string" && payload.owner_id ? payload.owner_id : existing.owner_id;
      if (payload.tax_id === `••••${String(existing.tax_id ?? "").slice(-4)}`) payload.tax_id = existing.tax_id;
      const columns = companyFields.filter((key) => key !== "owner_id" && payload[key] !== undefined);
      const existingRepeats = await readRepeats(connection, req.params.id);
      const changes = {};
      for (const key of columns) {
        const previous = existing[key] ?? null;
        const next = payload[key] ?? null;
        if (JSON.stringify(previous) !== JSON.stringify(next)) {
          changes[key] = key === "tax_id"
            ? { from: maskTaxId(previous), to: maskTaxId(next) }
            : { from: previous, to: next };
        }
      }
      for (const section of Object.keys(repeatDefinitions)) {
        if (JSON.stringify(existingRepeats[section]) !== JSON.stringify(repeats[section])) {
          changes[`repeats.${section}`] = {
            from: existingRepeats[section],
            to: repeats[section],
          };
        }
      }
      if (Boolean(existing.is_draft) !== draft) changes.is_draft = { from: Boolean(existing.is_draft), to: draft };
      if (ownerId !== existing.owner_id) changes.owner_id = { from: existing.owner_id, to: ownerId };

      const companyAssignments = [...columns.map((key) => `\`${key}\` = ?`), "owner_id = ?", "version = version + 1", "updated_by = ?"];
      const companyValues = [
        ...columns.map((key) => databaseValue(key, payload[key])),
        ownerId,
        sessionUser.id,
        req.params.id,
      ];
      await connection.execute(
        `UPDATE ats_companies SET ${companyAssignments.join(", ")}, is_draft = ? WHERE record_id = ?`,
        [...companyValues.slice(0, -1), draft, req.params.id],
      );
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [payload.name?.trim() || "Draft company", mainDetail(payload), payload.status || existing.status, req.params.id],
      );
      await saveRepeats(connection, req.params.id, repeats);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      if (Object.keys(changes).length > 0) {
        await insertRecordActivity(connection, {
          recordId: req.params.id,
          module: moduleName,
          action: "updated",
          actorId: sessionUser.id,
          actorName: sessionUser.name,
          changes,
        });
      }
      return { updated: true };
    });
    if (saved.missing) return res.status(404).json({ message: "Company record not found." });
    if (saved.conflict) return res.status(409).json({ message: "This record changed since it was opened. Reload it before saving." });
    if (saved.invalidType) return res.status(400).json({ message: "A company record cannot change between Client and Vendor." });
    if (saved.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: saved.referenceErrors });
    return res.json(await readCompany(pool, req.params.id));
  });

  return router;
}
