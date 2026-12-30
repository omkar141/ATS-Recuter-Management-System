import { randomUUID } from "node:crypto";
import express from "express";
import { insertRecordActivity, withTransaction } from "../db/transactions.js";
import { requireModuleAccess } from "../middleware/require-auth.js";
import { isoDate, isoDateTime } from "../lib/date-values.js";
import { applyFieldPermissions, loadFormConfig, parseCustomFields, persistCustomFields, validateValuesAgainstFormConfig } from "../lib/form-rules.js";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "../lib/amplify-data.js";
import { fetchParentRecordAmplify, listWorkspaceUsersAmplify, loadFormConfigAny, logActivityAmplify, readChildRowsAmplify, replaceChildRowsAmplify, throwIfDataError } from "../lib/amplify-crud.js";

async function readInterviewAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data: i, error } = await client.from("ats_interviews").select("*").eq("record_id", id).maybeSingle();
  throwIfDataError(error, "Failed to load interview.");
  if (!i) return null;
  const [parent, panel, feedbackRows] = await Promise.all([
    fetchParentRecordAmplify(id),
    readChildRowsAmplify("ats_interview_panel", "interview_id", id),
    client.from("ats_interview_feedback").select("*").eq("interview_id", id).maybeSingle(),
  ]);
  const fb = feedbackRows?.data ?? null;
  return {
    ...i,
    id: parent?.id ?? id,
    module: parent?.module ?? moduleName,
    name: parent?.name ?? "",
    detail: parent?.detail ?? "",
    status: i.status ?? parent?.status ?? "Scheduled",
    owner: parent?.owner ?? "",
    custom_fields: parent?.custom_fields ?? {},
    updated: parent?.updated_at ?? i.updated_at,
    version: Number(i.version ?? 1),
    is_draft: Boolean(i.is_draft),
    send_invite: Boolean(i.send_invite),
    panel: panel.map(({ interview_id, position, ...rest }) => rest),
    feedback: fb ? { tech_score: fb.tech_score, comm_score: fb.comm_score, fit_score: fb.fit_score, comments: fb.comments, result: fb.result, next_step: fb.next_step } : null,
  };
}

const moduleName = "Interviews & Offers";
const fields = [
  "submission_id", "round_no", "type", "interview_date", "start_time", "time_zone", "duration_min",
  "mode", "meeting_url", "location", "dial_in", "coordinator_id", "prep_notes", "send_invite", "status",
];
const textLimits = {
  type: 32, time_zone: 64, mode: 16, meeting_url: 2048, location: 255, dial_in: 500,
  coordinator_id: 255, status: 16, result: 16,
};
const types = ["Screening", "Mock", "Technical", "Managerial", "HR", "Client"];
const modes = ["Phone", "Video", "Onsite"];
const statuses = ["Scheduled", "Rescheduled", "Completed", "Cancelled", "No show"];
const results = ["Selected", "Rejected", "Hold"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
}

function zonedDateTime(date, time, timeZone) {
  if (!validDate(date) || !validTime(time)) return NaN;
  try {
    const [year, month, day] = date.split("-").map(Number);
    const [hour, minute, second = "0"] = time.split(":").map(Number);
    const wallClock = Date.UTC(year, month - 1, day, hour, minute, second);
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    let instant = wallClock;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(instant))
        .filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
      const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
      const correction = wallClock - represented;
      if (correction === 0) return instant;
      instant += correction;
    }
    return NaN;
  } catch {
    return NaN;
  }
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validateInterview(data, draft = false, now = new Date()) {
  const errors = {};
  const required = [
    "submission_id", "round_no", "type", "interview_date", "start_time", "time_zone",
    "duration_min", "mode", "status",
  ];
  if (!draft) {
    for (const key of required) {
      if (data[key] === undefined || data[key] === null || data[key] === "") errors[key] = "This field is required.";
    }
  }
  for (const [key, maximum] of Object.entries(textLimits)) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") data[key] = value.trim();
  }
  for (const [key, maximum] of [["prep_notes", 20000], ["comments", 20000], ["next_step", 2000]]) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.length > maximum)) {
      errors[key] = `Must be text no longer than ${maximum} characters.`;
    } else if (typeof value === "string") data[key] = value.trim();
  }
  if (data.type != null && !types.includes(data.type)) errors.type = "Choose a valid interview type.";
  if (data.mode != null && !modes.includes(data.mode)) errors.mode = "Choose Phone, Video, or Onsite.";
  if (data.status != null && !statuses.includes(data.status)) errors.status = "Choose a valid interview status.";
  if (data.result != null && data.result !== "" && !results.includes(data.result)) errors.result = "Choose a valid result.";

  if (data.round_no !== undefined && data.round_no !== null && data.round_no !== ""
    && (!Number.isInteger(data.round_no) || data.round_no < 1 || data.round_no > 100)) {
    errors.round_no = "Round number must be a whole number from 1 to 100.";
  }
  if (data.duration_min !== undefined && data.duration_min !== null && data.duration_min !== ""
    && (!Number.isInteger(data.duration_min) || data.duration_min < 1 || data.duration_min > 1440)) {
    errors.duration_min = "Duration must be a whole number from 1 to 1,440 minutes.";
  }
  for (const key of ["tech_score", "comm_score", "fit_score"]) {
    const value = data[key];
    if (value === undefined || value === null || value === "") continue;
    if (!Number.isInteger(value) || value < 0 || value > 5) errors[key] = "Score must be a whole number from 0 to 5.";
  }
  if (data.send_invite !== undefined && data.send_invite !== null && typeof data.send_invite !== "boolean") {
    errors.send_invite = "Choose yes or no.";
  }
  if (data.interview_date !== undefined && data.interview_date !== null && data.interview_date !== "" && !validDate(data.interview_date)) {
    errors.interview_date = "Enter a valid calendar date.";
  }
  if (data.start_time !== undefined && data.start_time !== null && data.start_time !== "" && !validTime(data.start_time)) {
    errors.start_time = "Enter a valid time.";
  }
  if (data.time_zone && typeof data.time_zone === "string" && data.interview_date && data.start_time
    && validDate(data.interview_date) && validTime(data.start_time)) {
    const instant = zonedDateTime(data.interview_date, data.start_time, data.time_zone);
    if (!Number.isFinite(instant)) errors.time_zone = "Choose a valid time zone and local interview time.";
    else if (["Scheduled", "Rescheduled"].includes(data.status) && instant <= now.getTime()) {
      errors.interview_date = "Scheduled interviews must be in the future.";
    }
  } else if (data.time_zone && typeof data.time_zone === "string") {
    try { new Intl.DateTimeFormat("en-US", { timeZone: data.time_zone }); }
    catch { errors.time_zone = "Choose a valid IANA time zone."; }
  }
  if (data.mode === "Video" && !data.meeting_url) errors.meeting_url = "A meeting URL is required for video interviews.";
  if (data.meeting_url) {
    try {
      const url = new URL(data.meeting_url);
      if (!["http:", "https:"].includes(url.protocol)) errors.meeting_url = "Enter a valid HTTPS or HTTP meeting URL.";
    } catch { errors.meeting_url = "Enter a valid meeting URL."; }
  }
  if (data.mode === "Phone" && !data.dial_in) errors.dial_in = "Dial-in details are required for phone interviews.";
  if (data.mode === "Onsite" && !data.location) errors.location = "A location is required for onsite interviews.";
  if (data.status === "Completed") {
    for (const key of ["tech_score", "comm_score", "fit_score", "comments", "result", "next_step"]) {
      if (data[key] === undefined || data[key] === null || data[key] === "") errors[key] = "Required when an interview is completed.";
    }
  }
  if (data.panel !== undefined && data.panel !== null) {
    if (!Array.isArray(data.panel) || data.panel.length > 30) errors.panel = "Enter up to 30 panel members.";
    else {
      data.panel.forEach((member, index) => {
        if (!isObject(member)) {
          errors[`panel.${index}`] = "Enter a valid panel member.";
          return;
        }
        if (typeof member.name !== "string" || !member.name.trim() || member.name.length > 100) {
          errors[`panel.${index}.name`] = "Enter a panel member name up to 100 characters.";
        }
        if (member.email !== undefined && member.email !== null && member.email !== "" && !validEmail(member.email)) {
          errors[`panel.${index}.email`] = "Enter a valid panel email.";
        }
        if (member.title !== undefined && member.title !== null && (typeof member.title !== "string" || member.title.length > 100)) {
          errors[`panel.${index}.title`] = "Title must be no longer than 100 characters.";
        }
      });
    }
  }
  return errors;
}

function dbValue(key, value) {
  if (["interview_date"].includes(key) && value === "") return null;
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
  if (data.coordinator_id) {
    const [rows] = await connection.execute("SELECT id FROM `user` WHERE id = ? LIMIT 1", [data.coordinator_id]);
    if (!rows.length) errors.coordinator_id = "Choose an existing workspace user.";
  }
  return errors;
}

async function readInterview(connection, id) {
  const [rows] = await connection.execute(
    `SELECT r.id, r.module, r.name, r.detail, r.status AS record_status, r.owner, r.custom_fields, r.updated_at AS updated,
      i.*, s.name AS submission_name, COALESCE(u.name, i.updated_by) AS updated_by
     FROM ats_records r JOIN ats_interviews i ON i.record_id = r.id
     LEFT JOIN ats_records s ON s.id = i.submission_id
     LEFT JOIN \`user\` u ON u.id = i.updated_by
     WHERE r.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const record = rows[0];
  record.interview_date = isoDate(record.interview_date);
  record.updated = isoDateTime(record.updated);
  const [panel] = await connection.execute(
    "SELECT id, name, email, title, position FROM ats_interview_panel WHERE interview_id = ? ORDER BY position",
    [id],
  );
  const [feedback] = await connection.execute(
    "SELECT tech_score, comm_score, fit_score, comments, result, next_step FROM ats_interview_feedback WHERE interview_id = ? LIMIT 1",
    [id],
  );
  record.panel = panel;
  Object.assign(record, feedback[0] ?? {
    tech_score: null, comm_score: null, fit_score: null, comments: null, result: null, next_step: null,
  });
  record.send_invite = Boolean(record.send_invite);
  record.is_draft = Boolean(record.is_draft);
  record.version = Number(record.version);
  record.custom_fields = parseCustomFields(record.custom_fields);
  delete record.record_status;
  return record;
}

async function persistChildren(connection, id, data) {
  await connection.execute("DELETE FROM ats_interview_panel WHERE interview_id = ?", [id]);
  for (const [position, member] of (Array.isArray(data.panel) ? data.panel : []).entries()) {
    await connection.execute(
      "INSERT INTO ats_interview_panel (id, interview_id, name, email, title, position) VALUES (?, ?, ?, ?, ?, ?)",
      [randomUUID(), id, member.name.trim(), member.email?.trim() || null, member.title?.trim() || null, position],
    );
  }
  await connection.execute("DELETE FROM ats_interview_feedback WHERE interview_id = ?", [id]);
  if (["tech_score", "comm_score", "fit_score", "comments", "result", "next_step"].some((key) => data[key] != null && data[key] !== "")) {
    await connection.execute(
      `INSERT INTO ats_interview_feedback (id, interview_id, tech_score, comm_score, fit_score, comments, result, next_step)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), id, data.tech_score ?? null, data.comm_score ?? null, data.fit_score ?? null,
        data.comments ?? null, data.result ?? null, data.next_step ?? null],
    );
  }
}

async function insertInterview(connection, id, data, draft, user) {
  const name = data.submission_id ? `Interview · Round ${data.round_no ?? "—"}` : "Draft interview";
  await connection.execute(
    "INSERT INTO ats_records (id, module, name, detail, status, owner, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, moduleName, name, `${data.type ?? "Interview"} · ${data.interview_date ?? ""} ${data.start_time ?? ""}`.trim(), draft ? "Draft" : data.status, user.name, user.id],
  );
  const columns = ["record_id", ...fields, "version", "is_draft", "updated_by"];
  await connection.execute(
    `INSERT INTO ats_interviews (${columns.map((key) => `\`${key}\``).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    [id, ...fields.map((key) => dbValue(key, data[key])), 1, draft, user.id],
  );
  await persistChildren(connection, id, data);
}

export function createInterviewsRouter(pool, requireSession) {
  const router = express.Router();
  router.use(requireSession);
  router.use(requireModuleAccess("Interviews & Offers"));

  router.get("/lookups", async (_req, res) => {
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const [{ data: subs }, { data: recs }, users] = await Promise.all([
        client.from("ats_submissions").select("record_id, stage").eq("is_draft", false).limit(1000),
        client.from("ats_records").select("id, name").eq("module", "Submissions").order("name", { ascending: true }).limit(1000),
        listWorkspaceUsersAmplify(),
      ]);
      const subById = new Map((subs ?? []).filter((s) => !["Rejected", "Withdrawn"].includes(s.stage)).map((s) => [s.record_id, s]));
      const submissions = (recs ?? []).filter((r) => subById.has(r.id)).map((r) => ({ id: r.id, name: r.name, stage: subById.get(r.id).stage }));
      return res.json({ submissions, users });
    }
    const [submissions] = await pool.execute(
      `SELECT s.record_id AS id, r.name, s.stage
       FROM ats_submissions s JOIN ats_records r ON r.id = s.record_id
       WHERE s.is_draft = FALSE AND s.stage NOT IN ('Rejected', 'Withdrawn')
       ORDER BY r.name LIMIT 1000`,
    );
    const [users] = await pool.execute("SELECT id, name, email FROM `user` ORDER BY name LIMIT 1000");
    return res.json({ submissions, users });
  });

  router.get("/", async (req, res) => {
    const submissionId = typeof req.query.submission_id === "string" ? req.query.submission_id : null;
    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      let builder = client.from("ats_interviews").select("record_id").limit(500);
      if (submissionId) builder = builder.eq("submission_id", submissionId);
      const { data: rows, error } = await builder;
      throwIfDataError(error, "Failed to load interviews.");
      const interviews = [];
      for (const row of rows ?? []) {
        const rec = await readInterviewAmplify(row.record_id);
        if (rec) interviews.push(rec);
      }
      return res.json(interviews);
    }
    const [rows] = await pool.execute(
      `SELECT r.id FROM ats_records r JOIN ats_interviews i ON i.record_id = r.id
       WHERE (? IS NULL OR i.submission_id = ?) ORDER BY r.updated_at DESC LIMIT 500`,
      [submissionId, submissionId],
    );
    const interviews = [];
    for (const row of rows) interviews.push(await readInterview(pool, row.id));
    return res.json(interviews);
  });

  router.get("/:id", async (req, res) => {
    const record = isAmplifyDataApiEnabled() ? await readInterviewAmplify(req.params.id) : await readInterview(pool, req.params.id);
    if (!record) return res.status(404).json({ message: "Interview not found." });
    return res.json(record);
  });

  router.post("/", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Scheduled";
    data.send_invite ??= false;
    const formConfig = await loadFormConfigAny(pool, "Interviews");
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
    const errors = { ...validateInterview(data, draft), ...dynamicCheck.errors };
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const id = randomUUID();
    const user = req.session.user;

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const subRec = data.submission_id
        ? await client.from("ats_records").select("name").eq("id", data.submission_id).maybeSingle()
        : { data: null };
      const title = subRec.data?.name ? `Interview · ${subRec.data.name}` : "Draft interview";
      const status = draft ? "Draft" : data.status;
      const { error: rErr } = await client.from("ats_records").insert({
        id, module: moduleName, name: title, detail: `${data.type ?? "Interview"} · Round ${data.round_no ?? 1}`,
        status, owner: user.name, created_by: user.id,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      });
      throwIfDataError(rErr, "Failed to create interview record.");
      const intRow = { record_id: id, version: 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) intRow[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      const { error: iErr } = await client.from("ats_interviews").insert(intRow);
      throwIfDataError(iErr, "Failed to create interview.");
      await replaceChildRowsAmplify("ats_interview_panel", "interview_id", id, data.panel ?? [], (row) => ({
        name: row.name, email: row.email || null, title: row.title || null,
      }));
      if (data.feedback && isObject(data.feedback)) {
        await client.from("ats_interview_feedback").upsert({
          id: randomUUID(), interview_id: id,
          tech_score: data.feedback.tech_score ?? null, comm_score: data.feedback.comm_score ?? null,
          fit_score: data.feedback.fit_score ?? null, comments: data.feedback.comments ?? null,
          result: data.feedback.result ?? null, next_step: data.feedback.next_step ?? null,
        }, { onConflict: "interview_id" });
      }
      await logActivityAmplify({ recordId: id, module: moduleName, action: "created", actorId: user.id, actorName: user.name, changes: { status: { from: null, to: status } } });
      return res.status(201).json(await readInterviewAmplify(id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      await insertInterview(connection, id, data, draft, user);
      await persistCustomFields(connection, id, dynamicCheck.customFields);
      await insertRecordActivity(connection, {
        recordId: id, module: moduleName, action: "created", actorId: user.id, actorName: user.name,
        changes: Object.fromEntries(fields.map((key) => [key, { from: null, to: data[key] ?? null }])),
      });
      return { created: true };
    });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.status(201).json(await readInterview(pool, id));
  });

  router.patch("/:id", async (req, res) => {
    const data = isObject(req.body?.data) ? { ...req.body.data } : {};
    const draft = req.body?.draft === true;
    data.status ??= "Scheduled";
    data.send_invite ??= false;
    const errors = validateInterview(data, draft);
    if (Object.keys(errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: errors });
    const user = req.session.user;
    const formConfig = await loadFormConfigAny(pool, "Interviews");

    if (isAmplifyDataApiEnabled()) {
      const client = getAmplifyServiceClient();
      const { data: existing } = await client.from("ats_interviews").select("*").eq("record_id", req.params.id).maybeSingle();
      if (!existing) return res.status(404).json({ message: "Interview not found." });
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(existing.version)) {
        return res.status(409).json({ message: "This interview changed since it was opened. Reload it before saving." });
      }
      const parent = await fetchParentRecordAmplify(req.params.id);
      const permitted = applyFieldPermissions({ config: formConfig, data, customFields: req.body?.custom_fields, previousData: existing, previousCustomFields: parent?.custom_fields ?? {}, userRole: user.role });
      Object.assign(data, permitted.data);
      const dynamicCheck = validateValuesAgainstFormConfig({ config: formConfig, data, customFields: permitted.customFields, userRole: user.role, draft });
      if (Object.keys(dynamicCheck.errors).length) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: dynamicCheck.errors });
      const patch = { version: Number(existing.version) + 1, is_draft: draft, updated_by: user.id };
      for (const key of fields) patch[key] = data[key] === undefined || data[key] === "" ? null : data[key];
      const { error: uErr } = await client.from("ats_interviews").update(patch).eq("record_id", req.params.id);
      throwIfDataError(uErr, "Failed to update interview.");
      const status = draft ? "Draft" : data.status;
      await client.from("ats_records").update({
        status,
        detail: `${data.type ?? "Interview"} · Round ${data.round_no ?? 1}`,
        custom_fields: Object.keys(dynamicCheck.customFields ?? {}).length ? dynamicCheck.customFields : null,
      }).eq("id", req.params.id);
      await replaceChildRowsAmplify("ats_interview_panel", "interview_id", req.params.id, data.panel ?? [], (row) => ({
        name: row.name, email: row.email || null, title: row.title || null,
      }));
      if (data.feedback && isObject(data.feedback)) {
        await client.from("ats_interview_feedback").upsert({
          id: randomUUID(), interview_id: req.params.id,
          tech_score: data.feedback.tech_score ?? null, comm_score: data.feedback.comm_score ?? null,
          fit_score: data.feedback.fit_score ?? null, comments: data.feedback.comments ?? null,
          result: data.feedback.result ?? null, next_step: data.feedback.next_step ?? null,
        }, { onConflict: "interview_id" });
      }
      await logActivityAmplify({ recordId: req.params.id, module: moduleName, action: "updated", actorId: user.id, actorName: user.name, changes: { status: { from: existing.status, to: status } } });
      return res.json(await readInterviewAmplify(req.params.id));
    }
    const result = await withTransaction(pool, async (connection) => {
      const [rows] = await connection.execute("SELECT i.*, r.custom_fields FROM ats_interviews i JOIN ats_records r ON r.id = i.record_id WHERE i.record_id = ? LIMIT 1 FOR UPDATE", [req.params.id]);
      if (!rows.length) return { missing: true };
      if (!Number.isInteger(req.body?.version) || Number(req.body.version) !== Number(rows[0].version)) return { conflict: true };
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
      const referenceErrors = await validateReferences(connection, data);
      if (Object.keys(referenceErrors).length) return { referenceErrors };
      const [existingPanel] = await connection.execute(
        "SELECT name, email, title FROM ats_interview_panel WHERE interview_id = ? ORDER BY position",
        [req.params.id],
      );
      const [existingFeedbackRows] = await connection.execute(
        "SELECT tech_score, comm_score, fit_score, comments, result, next_step FROM ats_interview_feedback WHERE interview_id = ? LIMIT 1",
        [req.params.id],
      );
      const previousState = {
        ...rows[0],
        interview_date: isoDate(rows[0].interview_date),
        send_invite: Boolean(rows[0].send_invite),
        panel: existingPanel,
        ...(existingFeedbackRows[0] ?? {
          tech_score: null, comm_score: null, fit_score: null, comments: null, result: null, next_step: null,
        }),
      };
      const changes = {};
      for (const key of [...fields, "panel", "tech_score", "comm_score", "fit_score", "comments", "result", "next_step"]) {
        const previous = previousState[key] ?? null;
        const next = data[key] ?? null;
        if (JSON.stringify(previous) !== JSON.stringify(next)) changes[key] = { from: previous, to: next };
      }
      await connection.execute(
        `UPDATE ats_interviews SET ${fields.map((key) => `\`${key}\` = ?`).join(", ")}, version = version + 1, is_draft = ?, updated_by = ? WHERE record_id = ?`,
        [...fields.map((key) => dbValue(key, data[key])), draft, user.id, req.params.id],
      );
      await persistChildren(connection, req.params.id, data);
      await persistCustomFields(connection, req.params.id, dynamicCheck.customFields);
      await connection.execute(
        "UPDATE ats_records SET name = ?, detail = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
        [`Interview · Round ${data.round_no ?? "—"}`, `${data.type ?? "Interview"} · ${data.interview_date ?? ""} ${data.start_time ?? ""}`.trim(), draft ? "Draft" : data.status, req.params.id],
      );
      await insertRecordActivity(connection, {
        recordId: req.params.id, module: moduleName, action: "updated", actorId: user.id, actorName: user.name, changes,
      });
      return { updated: true };
    });
    if (result.missing) return res.status(404).json({ message: "Interview not found." });
    if (result.conflict) return res.status(409).json({ message: "This interview changed since it was opened. Reload it before saving." });
    if (result.referenceErrors) return res.status(400).json({ message: "Review the highlighted fields.", fieldErrors: result.referenceErrors });
    return res.json(await readInterview(pool, req.params.id));
  });

  return router;
}
