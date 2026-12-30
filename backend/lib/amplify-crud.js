import { randomUUID } from "node:crypto";
import { getAmplifyServiceClient, isAmplifyDataApiEnabled } from "./amplify-data.js";
import { getDefaultFormConfig } from "../db/form-defaults.js";
import { loadFormConfig, normalizeFormConfig, parseCustomFields } from "./form-rules.js";

export function throwIfDataError(error, fallback) {
  if (!error) return;
  const err = new Error(error.message || fallback);
  err.code = error.code;
  err.details = error.details;
  err.hint = error.hint;
  throw err;
}

export function cleanNullableStrings(row, preserveKeys = new Set(["name", "detail", "title", "owner", "updated_by", "created_by", "owner_id", "module", "status", "stage", "record_id", "id", "country"])) {
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === undefined) continue;
    if (value === "" && !preserveKeys.has(key)) {
      out[key] = null;
    } else {
      out[key] = value;
    }
  }
  return out;
}

export async function loadFormConfigAny(pool, moduleName) {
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

export async function readChildRowsAmplify(table, fkColumn, fkValue) {
  const client = getAmplifyServiceClient();
  const { data, error } = await client
    .from(table)
    .select("*")
    .eq(fkColumn, fkValue)
    .order("position", { ascending: true });
  throwIfDataError(error, `Failed to load ${table}.`);
  return data ?? [];
}

export async function replaceChildRowsAmplify(table, fkColumn, fkValue, rows, mapRow) {
  const client = getAmplifyServiceClient();
  const { error: delErr } = await client.from(table).delete().eq(fkColumn, fkValue);
  throwIfDataError(delErr, `Failed to clear ${table}.`);
  if (!Array.isArray(rows) || rows.length === 0) return;
  const payload = rows.map((row, position) => cleanNullableStrings({
    id: row.id && typeof row.id === "string" && row.id.trim() ? row.id : randomUUID(),
    [fkColumn]: fkValue,
    ...mapRow(row, position),
    position,
  }));
  const { error: insErr } = await client.from(table).insert(payload);
  throwIfDataError(insErr, `Failed to save ${table}.`);
}

export async function logActivityAmplify({ recordId, module, action, actorId, actorName, changes }) {
  const client = getAmplifyServiceClient();
  await client.from("ats_record_activity").insert({
    id: randomUUID(),
    record_id: recordId,
    module,
    action,
    actor_id: actorId,
    actor_name: actorName,
    changes,
  });
}

export async function listWorkspaceUsersAmplify() {
  try {
    const { createServerAdmin } = await import("@aws-amplifygen3/auth-js/server");
    const admin = createServerAdmin({ baseUrl: `${process.env.AMPLIFY_BACKEND_URL.trim().replace(/\/+$/, "")}/auth` });
    const listed = await admin.listUsers({ limit: 1000, offset: 0 });
    return (listed.data?.users ?? []).map((u) => ({
      id: u.id,
      name: u.name ?? u.email ?? "User",
      email: u.email ?? "",
    }));
  } catch {
    return [];
  }
}

export async function fetchParentRecordAmplify(id) {
  const client = getAmplifyServiceClient();
  const { data, error } = await client
    .from("ats_records")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfDataError(error, "Failed to load parent record.");
  if (!data) return null;
  return {
    ...data,
    custom_fields: parseCustomFields(data.custom_fields),
  };
}

