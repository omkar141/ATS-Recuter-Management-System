import { DEFAULT_FORM_CONFIGS, FORM_MODULES, getDefaultFormConfig } from "../db/form-defaults.js";
import { isPgMissingTable } from "../db/pg-adapter.js";

const ALLOWED_TYPES = new Set([
  "text", "textarea", "number", "date", "select", "multiselect", "toggle", "email", "url", "phone", "password", "file",
]);
const ALLOWED_ROLES = new Set(["user", "admin"]);
const NO_SPECIAL_CHARS_PATTERN = /^[A-Za-z0-9\s]+$/;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function safeRegex(pattern) {
  if (typeof pattern !== "string" || !pattern.trim()) return null;
  if (pattern.length > 200) throw new Error("Pattern must be 200 characters or fewer.");
  return new RegExp(pattern);
}

export function normalizeFormConfig(moduleName, storedConfig) {
  const defaults = getDefaultFormConfig(moduleName);
  if (!defaults) return null;
  if (!storedConfig || !Array.isArray(storedConfig.fields)) return defaults;

  const defaultByKey = new Map(defaults.fields.map((item) => [item.key, item]));
  const removedFields = new Set(Array.isArray(storedConfig.removedFields)
    ? storedConfig.removedFields.filter((key) => typeof key === "string" && defaultByKey.has(key))
    : []);
  const merged = [];
  const seen = new Set();

  for (const raw of storedConfig.fields) {
    if (!isObject(raw) || typeof raw.key !== "string" || !raw.key.trim()) continue;
    const key = raw.key.trim();
    if (removedFields.has(key)) continue;
    if (seen.has(key)) continue;
    seen.add(key);

    const base = defaultByKey.get(key);
    if (base) {
      merged.push({
        ...base,
        label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 100) : base.label,
        type: ALLOWED_TYPES.has(raw.type) ? raw.type : base.type,
        section: typeof raw.section === "string" && raw.section.trim() ? raw.section.trim().slice(0, 80) : base.section,
        order: Number.isInteger(raw.order) ? raw.order : merged.length,
        visible: typeof raw.visible === "boolean" ? raw.visible : base.visible,
        required: typeof raw.required === "boolean" ? raw.required : base.required,
        allowSpecialChars: typeof raw.allowSpecialChars === "boolean" ? raw.allowSpecialChars : base.allowSpecialChars,
        minLength: Number.isInteger(raw.minLength) && raw.minLength >= 0 ? raw.minLength : base.minLength,
        maxLength: Number.isInteger(raw.maxLength) && raw.maxLength >= 1 ? raw.maxLength : base.maxLength,
        pattern: typeof raw.pattern === "string" ? raw.pattern.slice(0, 200) : base.pattern,
        patternMessage: typeof raw.patternMessage === "string" ? raw.patternMessage.slice(0, 200) : base.patternMessage,
        placeholder: typeof raw.placeholder === "string" ? raw.placeholder.slice(0, 150) : base.placeholder,
        helpText: typeof raw.helpText === "string" ? raw.helpText.slice(0, 240) : base.helpText,
        readOnlyRoles: Array.isArray(raw.readOnlyRoles) ? raw.readOnlyRoles.filter((r) => r === "user") : [],
        hiddenRoles: Array.isArray(raw.hiddenRoles) ? raw.hiddenRoles.filter((r) => r === "user") : [],
        optionsSource: typeof raw.optionsSource === "string" && raw.optionsSource.trim() ? raw.optionsSource.trim() : base.optionsSource,
        options: Array.isArray(raw.options) ? raw.options.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim()) : base.options,
      });
    } else if (ALLOWED_TYPES.has(raw.type) && /^[a-z][a-z0-9_]{1,63}$/.test(key)) {
      merged.push({
        key,
        label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 100) : key,
        section: typeof raw.section === "string" && raw.section.trim() ? raw.section.trim().slice(0, 80) : "Custom fields",
        type: raw.type,
        builtIn: false,
        order: Number.isInteger(raw.order) ? raw.order : merged.length,
        visible: raw.visible !== false,
        required: raw.required === true,
        allowSpecialChars: raw.allowSpecialChars !== false,
        minLength: Number.isInteger(raw.minLength) && raw.minLength >= 0 ? raw.minLength : null,
        maxLength: Number.isInteger(raw.maxLength) && raw.maxLength >= 1 ? raw.maxLength : null,
        pattern: typeof raw.pattern === "string" ? raw.pattern.slice(0, 200) : "",
        patternMessage: typeof raw.patternMessage === "string" ? raw.patternMessage.slice(0, 200) : "",
        placeholder: typeof raw.placeholder === "string" ? raw.placeholder.slice(0, 150) : "",
        helpText: typeof raw.helpText === "string" ? raw.helpText.slice(0, 240) : "",
        readOnlyRoles: Array.isArray(raw.readOnlyRoles) ? raw.readOnlyRoles.filter((r) => r === "user") : [],
        hiddenRoles: Array.isArray(raw.hiddenRoles) ? raw.hiddenRoles.filter((r) => r === "user") : [],
        optionsSource: typeof raw.optionsSource === "string" && raw.optionsSource.trim() ? raw.optionsSource.trim() : null,
        options: Array.isArray(raw.options) ? [...new Set(raw.options.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim()))] : [],
      });
    }
  }

  // Ensure any newly introduced built-in fields are appended automatically
  for (const base of defaults.fields) {
    if (!seen.has(base.key) && !removedFields.has(base.key)) {
      merged.push({ ...base, order: merged.length });
    }
  }

  merged.sort((a, b) => a.order - b.order);
  return {
    module: moduleName,
    version: Number(storedConfig.version ?? 1),
    removedFields: [...removedFields],
    fields: merged.map((item, index) => ({ ...item, order: index })),
  };
}

export function validateFormConfigPayload(moduleName, body) {
  if (!FORM_MODULES.includes(moduleName)) return { error: "Choose a valid module." };
  if (!isObject(body) || !Array.isArray(body.fields)) return { error: "Fields must be a list." };
  if (body.fields.length > 200) return { error: "A module form cannot exceed 200 fields." };

  const defaults = DEFAULT_FORM_CONFIGS[moduleName];
  const defaultKeys = new Set(defaults.map((item) => item.key));
  const removedFields = Array.isArray(body.removedFields)
    ? [...new Set(body.removedFields.filter((key) => typeof key === "string" && defaultKeys.has(key)))]
    : [];
  const removedSet = new Set(removedFields);
  const seenKeys = new Set();
  const normalized = [];

  for (const [index, raw] of body.fields.entries()) {
    if (!isObject(raw)) return { error: `Field ${index + 1} is invalid.` };
    const key = typeof raw.key === "string" ? raw.key.trim() : "";
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(key)) {
      return { error: `Field key "${key}" must use lowercase letters, numbers, and underscores only.` };
    }
    if (seenKeys.has(key)) return { error: `Duplicate field key "${key}".` };
    seenKeys.add(key);

    const builtIn = defaultKeys.has(key);
    const label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (!label || label.length > 100) return { error: `Field "${key}" needs a label (1–100 characters).` };

    const type = typeof raw.type === "string" ? raw.type : builtIn ? defaults.find((item) => item.key === key).type : "text";
    if (!ALLOWED_TYPES.has(type)) return { error: `Field "${label}" has an unsupported type.` };

    const section = typeof raw.section === "string" && raw.section.trim()
      ? raw.section.trim().slice(0, 80)
      : "General";
    const minLength = raw.minLength === null || raw.minLength === undefined || raw.minLength === ""
      ? null
      : Number(raw.minLength);
    const maxLength = raw.maxLength === null || raw.maxLength === undefined || raw.maxLength === ""
      ? null
      : Number(raw.maxLength);
    if (minLength !== null && (!Number.isInteger(minLength) || minLength < 0 || minLength > 20000)) {
      return { error: `Minimum length for "${label}" must be a whole number from 0 to 20,000.` };
    }
    if (maxLength !== null && (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 50000)) {
      return { error: `Maximum length for "${label}" must be a whole number from 1 to 50,000.` };
    }
    if (minLength !== null && maxLength !== null && minLength > maxLength) {
      return { error: `Minimum length cannot exceed maximum length for "${label}".` };
    }

    const pattern = typeof raw.pattern === "string" ? raw.pattern.trim() : "";
    if (pattern) {
      try {
        safeRegex(pattern);
      } catch {
        return { error: `Custom pattern for "${label}" is not a valid regular expression.` };
      }
    }

    const optionsSource = typeof raw.optionsSource === "string" && raw.optionsSource.trim()
      ? raw.optionsSource.trim()
      : null;
    if (optionsSource && !/^[a-z][a-z0-9_]{1,79}$/.test(optionsSource)) {
      return { error: `Dropdown source key for "${label}" is invalid.` };
    }

    const options = Array.isArray(raw.options)
      ? [...new Set(raw.options.filter((v) => typeof v === "string").map((v) => v.trim()).filter(Boolean))]
      : [];
    if (Array.isArray(raw.options)) {
      const lowered = raw.options.filter((v) => typeof v === "string").map((v) => v.trim().toLowerCase()).filter(Boolean);
      if (new Set(lowered).size !== lowered.length) {
        return { error: `Field "${label}" contains duplicate dropdown options.` };
      }
    }

    const readOnlyRoles = Array.isArray(raw.readOnlyRoles)
      ? raw.readOnlyRoles.filter((role) => ALLOWED_ROLES.has(role) && role !== "admin")
      : [];
    const hiddenRoles = Array.isArray(raw.hiddenRoles)
      ? raw.hiddenRoles.filter((role) => ALLOWED_ROLES.has(role) && role !== "admin")
      : [];

    normalized.push({
      key,
      label,
      section,
      type,
      builtIn,
      order: index,
      visible: raw.visible !== false,
      required: raw.required === true,
      allowSpecialChars: raw.allowSpecialChars !== false,
      minLength,
      maxLength,
      pattern,
      patternMessage: typeof raw.patternMessage === "string" ? raw.patternMessage.trim().slice(0, 200) : "",
      placeholder: typeof raw.placeholder === "string" ? raw.placeholder.trim().slice(0, 150) : "",
      helpText: typeof raw.helpText === "string" ? raw.helpText.trim().slice(0, 240) : "",
      readOnlyRoles: [...new Set(readOnlyRoles)],
      hiddenRoles: [...new Set(hiddenRoles)],
      optionsSource,
      options,
    });
  }

  if (normalized.some((field) => removedSet.has(field.key))) return { error: "A removed field cannot also be included in the form." };
  return { fields: normalized, removedFields };
}

export async function loadFormConfig(pool, moduleName) {
  const defaults = getDefaultFormConfig(moduleName);
  if (!defaults) return null;
  if (!pool || typeof pool.execute !== "function") return defaults;
  try {
    const [rows] = await pool.execute(
      "SELECT config, version FROM ats_form_configs WHERE module = ? LIMIT 1",
      [moduleName],
    );
    if (!rows.length) return defaults;
    const raw = typeof rows[0].config === "string" ? JSON.parse(rows[0].config) : rows[0].config;
    return normalizeFormConfig(moduleName, { ...raw, version: rows[0].version });
  } catch (error) {
    // Gracefully fall back if table hasn't been migrated yet
    if (isPgMissingTable(error)) return defaults;
    throw error;
  }
}

export function applyFieldPermissions({ config, data, customFields, previousData, previousCustomFields, userRole }) {
  if (!config || userRole === "admin") return { data, customFields };
  const nextData = { ...(data ?? {}) };
  const nextCustom = { ...(customFields ?? {}) };
  const role = userRole === "admin" ? "admin" : "user";

  for (const field of config.fields) {
    const locked = !field.visible || field.hiddenRoles.includes(role) || field.readOnlyRoles.includes(role);
    if (!locked) continue;
    if (field.builtIn) {
      if (previousData && Object.hasOwn(previousData, field.key)) nextData[field.key] = previousData[field.key];
      else if (Object.hasOwn(nextData, field.key) && !previousData) delete nextData[field.key];
    } else if (previousCustomFields && Object.hasOwn(previousCustomFields, field.key)) {
      nextCustom[field.key] = previousCustomFields[field.key];
    } else if (Object.hasOwn(nextCustom, field.key) && !previousCustomFields) {
      delete nextCustom[field.key];
    }
  }
  return { data: nextData, customFields: nextCustom };
}

function isEmpty(value) {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

export function validateValuesAgainstFormConfig({ config, data, customFields, userRole, draft = false }) {
  const errors = {};
  const sanitizedCustomFields = {};
  if (!config) return { errors, customFields: isObject(customFields) ? customFields : {} };

  const sourceCustom = isObject(customFields) ? customFields : {};
  const role = userRole === "admin" ? "admin" : "user";

  for (const field of config.fields) {
    const isHidden = !field.visible || field.hiddenRoles.includes(role);
    const isReadOnly = field.readOnlyRoles.includes(role);
    const value = field.builtIn ? data?.[field.key] : sourceCustom[field.key];
    const errorKey = field.builtIn ? field.key : `custom_fields.${field.key}`;

    if (!field.builtIn && value !== undefined && value !== null && value !== "") {
      sanitizedCustomFields[field.key] = value;
    }

    if (isHidden || isReadOnly) continue;

    if (!draft && field.required && isEmpty(value)) {
      errors[errorKey] = `${field.label} is required.`;
      continue;
    }

    if (isEmpty(value)) continue;

    if (!field.builtIn && field.type === "file" && (!isObject(value) || typeof value.id !== "string" || typeof value.name !== "string")) {
      errors[errorKey] = `${field.label} must be an uploaded file.`;
      continue;
    }

    if (typeof value === "string") {
      const trimmed = value.trim();
      if (field.minLength !== null && trimmed.length < field.minLength) {
        errors[errorKey] = `${field.label} must be at least ${field.minLength} characters.`;
        continue;
      }
      if (field.maxLength !== null && trimmed.length > field.maxLength) {
        errors[errorKey] = `${field.label} must be no longer than ${field.maxLength} characters.`;
        continue;
      }
      if (!field.allowSpecialChars && ["text", "textarea"].includes(field.type) && !NO_SPECIAL_CHARS_PATTERN.test(trimmed)) {
        errors[errorKey] = `${field.label} cannot contain special characters.`;
        continue;
      }
      if (field.pattern) {
        try {
          const regex = safeRegex(field.pattern);
          if (regex && !regex.test(trimmed)) {
            errors[errorKey] = field.patternMessage || `${field.label} does not match the required format.`;
            continue;
          }
        } catch {
          // Ignore malformed regex already prevented at save time
        }
      }
      if (!field.builtIn) {
        if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          errors[errorKey] = `${field.label} must be a valid email address.`;
        } else if (field.type === "url") {
          try {
            const parsed = new URL(trimmed);
            if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("bad protocol");
          } catch {
            errors[errorKey] = `${field.label} must be a valid URL.`;
          }
        } else if (field.type === "phone" && !/^\+?[0-9 ().-]{7,24}$/.test(trimmed)) {
          errors[errorKey] = `${field.label} must be a valid phone number.`;
        } else if (field.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
          errors[errorKey] = `${field.label} must be a valid date.`;
        }
      }
    } else if (!field.builtIn) {
      if (field.type === "number" && (typeof value !== "number" || !Number.isFinite(value))) {
        errors[errorKey] = `${field.label} must be a valid number.`;
      } else if (field.type === "toggle" && typeof value !== "boolean") {
        errors[errorKey] = `${field.label} must be Yes or No.`;
      } else if (field.type === "multiselect" && (!Array.isArray(value) || value.some((item) => typeof item !== "string"))) {
        errors[errorKey] = `${field.label} must be a list of values.`;
      }
    }
  }

  return { errors, customFields: sanitizedCustomFields };
}

export function parseCustomFields(raw) {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isObject(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isObject(raw) ? raw : {};
}

export async function persistCustomFields(connection, recordId, customFields) {
  const value = isObject(customFields) && Object.keys(customFields).length > 0
    ? JSON.stringify(customFields)
    : null;
  await connection.execute(
    "UPDATE ats_records SET custom_fields = ? WHERE id = ?",
    [value, recordId],
  );
}
