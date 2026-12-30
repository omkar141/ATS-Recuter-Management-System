import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { isoDate, isoDateTime } from "../lib/date-values.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, loadFormConfigAny, logActivityAmplify, readChildRowsAmplify, replaceChildRowsAmplify, throwIfDataError } from "../lib/amplify-crud.js";

async function readOfferAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: o, error } = await client.from("ats_offers").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load offer.");
  if (!o) return null;
  const [parent, onboarding] = await Promise.all([
    fetchParentRecordAmplify(id),
    readChildRowsAmplify("ats_offer_onboarding_items", "offer_id", id),
  ]);
  return {
    ...o,
    id: parent?.id ?? id,
    module: parent?.module ?? moduleName,
    name: parent?.name ?? "Offer",
    detail: parent?.detail ?? "",
    status: o.status ?? parent?.status ?? "Draft",
    owner: parent?.owner ?? "",
    custom_fields: parent?.custom_fields ?? {},
    updated: parent?.updated_at ?? o.updated_at,
    version: Number(o.version ?? 1),
    is_draft: Boolean(o.is_draft),
    onboarding: onboarding.map(({ offer_id, position, ...rest }) => rest),
  };
}

const moduleName = "Interviews & Offers";
const fields = [
  "submission_id", "offer_date", "engagement_type", "pay_rate", "salary", "rate_unit", "bill_rate",
  "start_date", "end_date", "duration_months", "work_location", "work_mode", "benefits", "per_diem",
  "joining_bonus", "conversion_fee", "placement_fee_pct", "guarantee_days", "offer_file", "signed_file",
  "valid_until", "status", "decline_reason", "notes",
];
const jsonFields = new Set(["offer_file", "signed_file"]);
const dateFields = new Set(["offer_date", "start_date", "end_date", "valid_until"]);
const engagementTypes = ["W2", "C2C", "C2H", "FTE"];
const rateUnits = ["hourly", "yearly"];
const workModes = ["Remote", "Hybrid", "Onsite"];
const statuses = ["Draft", "Sent", "Accepted", "Declined", "Withdrawn"];
const onboardingStatuses = ["Pending", "In Progress", "Completed", "Not Applicable"];
const textLimits = {
  engagement_type: 16, rate_unit: 16, work_location: 255, work_mode: 16, status: 16,
};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validFile(value) {
  return isObject(value) && typeof value.id === "string" && value.id.length > 0
    && typeof value.name === "string" && value.name.length <= 255;
}

export function validateOffer(data, draft = false) {
  const errors = {};
  const required = ["submission_id", "offer_date", "engagement_type", "rate_unit", "bill_rate", "status"];
  if (!draft) {
    for (const key of required) {
      if (data[key] === undefined || data[key] === null || data[key] === "") errors[key] = "This field is required.";
    }
    if (data.status === "Accepted" && !validDate(data.start_date)) {
      errors.start_date = "A valid start date is required before accepting an offer.";
    }
    if ((data.pay_rate === undefined || data.pay_rate === null || data.pay_rate === "")
      && (data.salary === undefined || data.salary === null || data.salary === "")) {
      errors.pay_rate = "Enter a pay rate or salary.";
    }
  }
  for (const [key, maximum] of Object.entries(textLimits)) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") data[key] = value.trim();
  }
  for (const [key, maximum] of [
    ["benefits", 10000], ["decline_reason", 2000], ["notes", 20000], ["work_location", 255],
  ]) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") data[key] = value.trim();
  }
  if (data.engagement_type != null && !engagementTypes.includes(data.engagement_type)) {
    errors.engagement_type = "Choose W2, C2C, C2H, or FTE.";
  }
  if (data.rate_unit != null && !rateUnits.includes(data.rate_unit)) errors.rate_unit = "Choose hourly or yearly.";
  if (data.work_mode != null && data.work_mode !== "" && !workModes.includes(data.work_mode)) {
    errors.work_mode = "Choose Remote, Hybrid, or Onsite.";
  }
  if (data.status != null && !statuses.includes(data.status)) errors.status = "Choose a valid offer status.";
  if (data.pay_rate !== undefined && data.pay_rate !== null && data.pay_rate !== ""
    && (typeof data.pay_rate !== "number" || !Number.isFinite(data.pay_rate) || data.pay_rate < 0 || data.pay_rate > 99_999_999.99)) {
    errors.pay_rate = "Enter a valid non-negative pay rate.";
  }
  if (data.salary !== undefined && data.salary !== null && data.salary !== ""
    && (typeof data.salary !== "number" || !Number.isFinite(data.salary) || data.salary < 0 || data.salary > 9_999_999_999.99)) {
    errors.salary = "Enter a valid non-negative salary.";
  }
  if (data.pay_rate !== undefined && data.pay_rate !== null && data.pay_rate !== ""
    && data.salary !== undefined && data.salary !== null && data.salary !== "") {
    errors.salary = "Enter either a pay rate or salary, not both.";
  }
  for (const key of ["bill_rate", "per_diem", "joining_bonus", "conversion_fee"]) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 9_999_999_999.99) {
      errors[key] = "Enter a valid non-negative amount.";
    }
  }
  if (data.placement_fee_pct !== undefined && data.placement_fee_pct !== null && data.placement_fee_pct !== ""
    && (typeof data.placement_fee_pct !== "number" || !Number.isFinite(data.placement_fee_pct)
      || data.placement_fee_pct < 0 || data.placement_fee_pct > 100)) {
    errors.placement_fee_pct = "Placement fee must be between 0 and 100 percent.";
  }
  for (const key of ["duration_months", "guarantee_days"]) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    const max = key === "duration_months" ? 1200 : 36500;
    if (!Number.isInteger(value) || value < 0 || value > max) errors[key] = "Enter a valid whole number.";
  }
  for (const key of dateFields) {
    const value = data[key];
    if (value !== undefined && value !== null && value !== "" && !validDate(value)) errors[key] = "Enter a valid calendar date.";
  }
  if (validDate(data.start_date) && validDate(data.end_date) && data.end_date < data.start_date) {
    errors.end_date = "End date must be on or after the start date.";
  }
  if (validDate(data.offer_date) && validDate(data.valid_until) && data.valid_until < data.offer_date) {
    errors.valid_until = "Offer validity date must be on or after the offer date.";
  }
  if (data.status === "Declined" && !data.decline_reason) errors.decline_reason = "A decline reason is required for declined offers.";
  for (const key of ["offer_file", "signed_file"]) {
    if (data[key] !== undefined && data[key] !== null && data[key] !== "" && !validFile(data[key])) {
      errors[key] = "Choose a valid uploaded file.";
    }
  }
  if (data.onboarding !== undefined && data.onboarding !== null) {
    if (!Array.isArray(data.onboarding) || data.onboarding.length > 100) {
      errors.onboarding = "Enter up to 100 onboarding checklist items.";
    } else {
      data.onboarding.forEach((row, index) => {
        if (!isObject(row)) {
          errors[`onboarding.${index}`] = "Enter a valid onboarding item.";
          return;
        }
        if (typeof row.item !== "string" || !row.item.trim() || row.item.length > 200) {
          errors[`onboarding.${index}.item`] = "Enter an item name up to 200 characters.";
        }
        if (row.owner !== undefined && row.owner !== null && row.owner !== ""
          && (typeof row.owner !== "string" || row.owner.length > 255 || !validEmail(row.owner) && row.owner.trim().length === 0)) {
          errors[`onboarding.${index}.owner`] = "Owner must be a non-empty user ID or email up to 255 characters.";
        }
        if (row.due_date !== undefined && row.due_date !== null && row.due_date !== "" && !validDate(row.due_date)) {
          errors[`onboarding.${index}.due_date`] = "Enter a valid due date.";
        }
        if (row.status !== undefined && row.status !== null && !onboardingStatuses.includes(row.status)) {
          errors[`onboarding.${index}.status`] = "Choose a valid onboarding item status.";
        }
        if (row.file !== undefined && row.file !== null && row.file !== "" && !validFile(row.file)) {
          errors[`onboarding.${index}.file`] = "Choose a valid uploaded file.";
        }
      });
    }
  }
  return errors;
}

function dbValue(key, value) {
  if (jsonFields.has(key)) return value === undefined || value === null || value === "" ? null : JSON.stringify(value);
  if (dateFields.has(key) && value === "") return null;
  return value === undefined || value === "" ? null : value;
}

async function validateReferences(connection, data) {
  const errors = {};
  if (data.submission_id) {
    const [rows] = await connection.execute(
      "SELECT record_id FROM ats_submissions WHERE record_id = ? AND is_draft = FALSE AND stage NOT IN ('Rejected', 'Withdrawn') LIMIT 1",
      [data.submission_id],
    );
    if (!rows.length) errors.submission_id = "Choose a saved submission.";
  }
  const files = [
    ["offer_file", data.offer_file],
    ["signed_file", data.signed_file],
    ...(Array.isArray(data.onboarding) ? data.onboarding.map((row, index) => [`onboarding.${index}.file`, row?.file]) : []),
  ].filter(([, file]) => validFile(file));
  if (Array.isArray(data.onboarding)) {
    for (const [index, row] of data.onboarding.entries()) {
      if (typeof row?.owner !== "string" || !row.owner.trim()) continue;
      const owner = row.owner.trim();
      const [users] = await connection.execute(
        "SELECT id FROM `user` WHERE id = ? OR email = ? LIMIT 1",
        [owner, owner],
      );
      if (!users.length) errors[`onboarding.${index}.owner`] = "Choose an existing workspace user.";
    }
  }
  if (files.length) {
    const ids = [...new Set(files.map(([, file]) => file.id))];
    const [rows] = await connection.execute(
      `SELECT id FROM ats_uploads WHERE id IN (${ids.map(() => "?").join(",")})`,
      ids,
    );
    const found = new Set(rows.map((row) => row.id));
    for (const [field, file] of files) if (!found.has(file.id)) errors[field] = "The uploaded file is no longer available.";
  }
  return errors;
}

function parseJson(value) {
  return typeof value === "string" ? JSON.parse(value) : value;
}

async function readOffer(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.status AS record_status, r.owner, r.custom_fields, r.updated_at AS updated,
      o.*, s.name AS submission_name, COALESCE(u.name, o.updated_by) AS updated_by
     FROM ats_records r JOIN ats_offers o ON o.record_id = r.id
     LEFT JOIN ats_records s ON s.id = o.submission_id
     LEFT JOIN \`user\` u ON u.id = o.updated_by
     WHERE r.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const record = rows[0];
  for (const key of dateFields) record[key] = isoDate(record[key]);
  record.updated = isoDateTime(record.updated);
  for (const key of jsonFields) record[key] = parseJson(record[key]);
  const [onboarding] = await connection.execute(
    "SELECT id, item, owner, due_date, status, file, position FROM ats_offer_onboarding_items WHERE offer_id = ? ORDER BY position",
    [id],
  );
  record.onboarding = onboarding.map((item) => ({
    ...item, due_date: isoDate(item.due_date), file: parseJson(item.file),
  }));
  record.version = Number(record.version);
  record.is_draft = Boolean(record.is_draft);
  record.custom_fields = parseCustomFields(record.custom_fields);
  return record;
}

async function saveOnboarding(connection, offerId, items) {
  await connection.execute("DELETE FROM ats_offer_onboarding_items WHERE offer_id = ?", [offerId]);
  for (const [position, row] of (Array.isArray(items) ? items : []).entries()) {
    await connection.execute(
      `INSERT INTO ats_offer_onboarding_items (id, offer_id, item, owner, due_date, status, file, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), offerId, row.item.trim(), row.owner?.trim() || null, row.due_date || null,
        row.status ?? "Pending", row.file ? JSON.stringify(row.file) : null, position],
    );
  }
}

async function insertOffer(connection, id, data, draft, user) {
  const name = data.submission_id ? "Offer" : "Draft offer";
  await connection.execute(
    "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, moduleName, name, `${data.engagement_type ?? "Offer"} · ${data.work_location ?? ""}`.trim(), draft ? "Draft" : data.status, user.name, user.id],
  );
  const columns = ["record_id", ...fields, "version", "is_draft", "updated_by"];
  await connection.execute(
    `INSERT INTO ats_offers (${columns.map((key) => `\`${key}\``).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    [id, ...fields.map((key) => dbValue(key, data[key])), 1, draft, user.id],
  );
  await saveOnboarding(connection, id, data.onboarding);
}

export function createOffersRouter(pool, requireSession, { onStartPlacement } = {}) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Interviews & Offers"));

  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: subs }, { data: recs }] = await Promise.all([
        client.from("ats_submissions").select("record_id, stage").eq("is_draft", false).limit(1000),
        client.from("ats_records").select("id, name").eq("module", "Submissions").order("name", { ascending: true }).limit(1000),
      ]);
      const subById = new Map((subs ?? []).filter((s) => !["Rejected", "Withdrawn"].includes(s.stage)).map((s) => [s.record_id, s]));
      return res.json({ submissions: (recs ?? []).filter((r) => subById.has(r.id)).map((r) => ({ id: r.id, name: r.name, stage: subById.get(r.id).stage })) });
    }
    const [submissions] = await pool.execute(
      `SELECT s.record_id AS id, r.name, s.stage
       FROM ats_submissions s JOIN ats_records r ON r.id = s.record_id
       WHERE s.is_draft = FALSE AND s.stage NOT IN ('Rejected', 'Withdrawn')
       ORDER BY r.name LIMIT 1000`,
    );
    return res.json({ submissions });
  });

  router.get("/", async (req, res) => {
    const submissionId = typeof req.query.submission_id === "string" ? req.query.submission_id : null;
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      let builder = client.from("ats_offers").select("record_id").limit(500);
      if (submissionId) builder = builder.eq("submission_id", submissionId);
      const { data: rows, error } = await builder;
      throwIfDataError(error, "Failed to load offers.");
      const offers = [];
      for (const row of rows ?? []) {
        const rec = await readOfferAmplify(row.record_id);
        if (rec) offers.push(rec);
      }
      return res.json(offers);
    }
    const [rows] = await pool.execute(
      `SELECT r.id FROM ats_records r JOIN ats_offers o ON o.record_id = r.id
       WHERE (? IS NULL OR o.submission_id = ?) ORDER BY r.updated_at DESC LIMIT 500`,
      [submissionId, submissionId],
    );
    const offers = [];
    for (const row of rows) offers.push(await readOffer(pool, row.id));
    return res.json(offers);
  });

  router.get("/:id", async (req, res) => {
    const record = isAmplifyDataApiEnabled() ? await readOfferAmplify(req.params.id) : await readOffer(pool, req.params.id);
    if (!record) return res.status(404).json({ message: "Offer not found." });
    return res.json(record);
  });

  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Draft";
    const formConfig = await loadFormConfigAny(pool, "Offers");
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
    const errors = { ...validateOffer(data, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const id = randomUUID();
    const user = req.session.user;

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const status = draft ? "Draft" : data.status;
      const { error: rErr } = await client.from("ats_records").insert({
        id, module: moduleName, name: "Offer",
        detail: `${data.engagement_type ?? "Offer"} · ${data.work_location ?? ""}`.trim(),
        status, owner: user.name, created_by: user.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create offer record.");
      const offerRow = { record_id: id, version: 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) offerRow[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      const { error: oErr } = await client.from("ats_offers").insert(offerRow);
      throwIfDataError(oErr, "Failed to create offer.");
      await replaceChildRowsAmplify("ats_offer_onboarding_items", "offer_id", id, data.onboarding ?? [], (row) => ({
        item: row.item, owner: row.owner || null, due_date: row.due_date || null, status: row.status || "Pending", file: row.file ?? null,
      }));
      await logActivityAmplify({ recordId: id, module: moduleName, action: "created", actorId: user.id, actorName: user.name, changes: { status: { from: null, to: status } } });
      return res.status(201).json(await readOfferAmplify(id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      await insertOffer(connection, id, data, draft, user);
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: moduleName, action: "created", actorId: user.id, actorName: user.name,
        changes: Object.fromEntries(fields.map((key) => [key, { from: null, to: data[key] ?? null }])),
      });
      return { created: true };
    });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.status(201).json(await readOffer(pool, id));
  });

  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Draft";
    const errors = validateOffer(data, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const formConfig = await loadFormConfigAny(pool, "Offers");

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_offers").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Offer not found." });
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(existing.version)) {
        return res.status(409).json({ message: "This offer changed since it was opened. Reload it before saving." });
      }
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: existing, previousCustomFields: parent?.custom_fields ?? {}, userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const patch = { version: Number(existing.version) + 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) patch[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      const { error: uErr } = await client.from("ats_offers").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update offer.");
      await replaceChildRowsAmplify("ats_offer_onboarding_items", "offer_id", req.params.id, data.onboarding ?? [], (row) => ({
        item: row.item, owner: row.owner || null, due_date: row.due_date || null, status: row.status || "Pending", file: row.file ?? null,
      }));
      const status = draft ? "Draft" : data.status;
      await client.from("ats_records").update({
        detail: `${data.engagement_type ?? "Offer"} · ${data.work_location ?? ""}`.trim(),
        status,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: user.id, actorName: user.name, changes: { status: { from: existing.status, to: status } } });
      return res.json(await readOfferAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT o.*, r.custom_fields FROM ats_offers o JOIN ats_records r ON r.id = o.record_id WHERE o.record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      const existing = rows[0];
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(existing.version)) return { conflict: true };
      const previousCustom = parseCustomFields(existing.custom_fields);
      const permitted = applyFieldPermissions({
        config: formConfig,
        data,
        customFields: req.body?.custom_fields,
        previousData: existing,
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
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const changes = {};
      for (const key of fields) {
        const previous = (jsonFields.has(key) ? parseJson(existing[key]) : existing[key]) ?? null;
        const next = data[key] ?? null;
        if (JSON.stringify(previous) !== JSON.stringify(next)) changes[key] = { from: previous, to: next };
      }
      await connection.execute(
        `UPDATE ats_offers SET ${fields.map((key) => `\`${key}\` = ?`).join(", ")}, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [...fields.map((key) => dbValue(key, data[key])), draft, user.id, req.params.id],
      );
      await saveOnboarding(connection, req.params.id, data.onboarding);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        ["Offer", `${data.engagement_type ?? "Offer"} · ${data.work_location ?? ""}`.trim(), draft ? "Draft" : data.status, req.params.id],
      );
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: moduleName, action: "updated", actorId: user.id, actorName: user.name, changes,
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Offer not found." });
    if (result.conflict) return res.status(409).json({ message: "This offer changed since it was opened. Reload it before saving." });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.json(await readOffer(pool, req.params.id));
  });

  router.post("/:id/start-placement", async (req, res) => {
    if (typeof onStartPlacement !== "function") {
      return res.status(503).json({ message: "Placement creation is not configured." });
    }
    const user = req.session.user;

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: offer } = await client.from("ats_offers").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!offer) return res.status(404).json({ message: "Offer not found." });
      if (offer.status !== "Accepted") return res.status(409).json({ message: "Only an accepted offer can start a placement." });
      if (Number(req.body?.version) !== Number(offer.version)) return res.status(409).json({ message: "This offer changed since it was opened. Reload it before starting a placement." });
      const { data: existingPlc } = await client.from("ats_placements").select("record_id").eq("offer_id", req.params.id).maybeSingle();
      if (existingPlc) {
        const rec = await fetchParentRecordAmplify(existingPlc.record_id);
        return res.status(201).json({ ...rec, id: existingPlc.record_id });
      }
      const { data: sub } = await client.from("ats_submissions").select("candidate_id, requirement_id").eq("record_id", offer.submission_id).maybeSingle();
      const { data: reqRow } = sub?.requirement_id
        ? await client.from("ats_requirements").select("client_id").eq("record_id", sub.requirement_id).maybeSingle()
        : { data: null };
      const candRec = sub?.candidate_id ? await fetchParentRecordAmplify(sub.candidate_id) : null;
      const plcId = randomUUID();
      await client.from("ats_records").insert({
        id: plcId, module: "Placements", name: candRec?.name ? `Placement · ${candRec.name}` : "Placement",
        detail: `${offer.engagement_type ?? "C2C"} · ${offer.work_location ?? ""}`.trim(),
        status: "Active", owner: user.name, created_by: user.id,
      });
      await client.from("ats_placements").insert({
        record_id: plcId, offer_id: req.params.id, submission_id: offer.submission_id,
        candidate_id: sub?.candidate_id, requirement_id: sub?.requirement_id ?? null,
        client_id: reqRow?.client_id ?? null,
        start_date: offer.start_date || new Date().toISOString().slice(0, 10),
        end_date: offer.end_date || null, engagement_type: offer.engagement_type || "C2C",
        pay_rate: offer.pay_rate ?? null, salary: offer.salary ?? null, bill_rate: offer.bill_rate ?? 0,
        work_location: offer.work_location ?? null, work_mode: offer.work_mode ?? null,
        placement_fee_pct: offer.placement_fee_pct ?? null, guarantee_days: offer.guarantee_days ?? null,
        status: "Active", version: 1,
      });
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: user.id, actorName: user.name, changes: { placement: { from: null, to: plcId } } });
      return res.status(201).json(await fetchParentRecordAmplify(plcId));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT * FROM ats_offers WHERE record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      const offer = rows[0];
      if (offer.status !== "Accepted") return { notAccepted: true };
      if (Number(req.body?.version) !== Number(offer.version)) return { conflict: true };
      const [existingPlacements] = await connection.execute(
        "SELECT record_id FROM ats_placements WHERE offer_id = ? LIMIT 1",
        [req.params.id],
      );
      const placement = await onStartPlacement({
        connection,
        offerId: req.params.id,
        submissionId: offer.submission_id,
        offer,
        user,
      });
      if (!existingPlacements.length) {
        await insertRecordActivity(connection, {
          recordId: req.params.id,
          module: moduleName,
          action: "updated",
          actorId: user.id,
          actorName: user.name,
          changes: { placement: { from: null, to: placement.id } },
        });
      }
      return { placement };
    });
    if (result.missing) return res.status(404).json({ message: "Offer not found." });
    if (result.notAccepted) return res.status(409).json({ message: "Only an accepted offer can start a placement." });
    if (result.conflict) return res.status(409).json({ message: "This offer changed since it was opened. Reload it before starting a placement." });
    return res.status(201).json(result.placement);
  });

  return router;
}
