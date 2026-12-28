import type { FormConfig, FormFieldConfig } from "@/lib/ats-data";

export function fieldRule(config: FormConfig | null | undefined, key: string): FormFieldConfig | undefined {
  return config?.fields.find((item) => item.key === key);
}

export function isFieldHidden(rule: FormFieldConfig | undefined, role: string, hasConfiguration = false): boolean {
  // No config yet means the form should use its built-in fallback. Once a
  // config has loaded, a missing field means the administrator removed it.
  if (!rule) return hasConfiguration;
  if (role === "admin") return !rule.visible;
  return !rule.visible || rule.hiddenRoles.includes("user");
}

export function isFieldReadOnly(rule: FormFieldConfig | undefined, role: string): boolean {
  if (!rule) return false;
  if (role === "admin") return false;
  return rule.readOnlyRoles.includes("user");
}

export function isFieldRequired(rule: FormFieldConfig | undefined, fallback = false): boolean {
  return rule ? rule.required : fallback;
}

export function fieldLabel(rule: FormFieldConfig | undefined, fallback: string): string {
  return rule?.label || fallback;
}

export function customFieldsFor(config: FormConfig | null | undefined, role: string): FormFieldConfig[] {
  if (!config) return [];
  return config.fields
    .filter((item) => !item.builtIn && !isFieldHidden(item, role))
    .sort((a, b) => a.order - b.order);
}

export function validateFieldValue(rule: FormFieldConfig, value: unknown, draft = false): string | null {
  const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  if (!draft && rule.required && empty) return `${rule.label} is required.`;
  if (empty) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (rule.minLength !== null && trimmed.length < rule.minLength) {
      return `${rule.label} must be at least ${rule.minLength} characters.`;
    }
    if (rule.maxLength !== null && trimmed.length > rule.maxLength) {
      return `${rule.label} must be no longer than ${rule.maxLength} characters.`;
    }
    if (!rule.allowSpecialChars && ["text", "textarea"].includes(rule.type) && !/^[A-Za-z0-9\s]+$/.test(trimmed)) {
      return `${rule.label} cannot contain special characters.`;
    }
    if (rule.pattern) {
      try {
        if (!new RegExp(rule.pattern).test(trimmed)) {
          return rule.patternMessage || `${rule.label} does not match the required format.`;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function dedupeOptions(options: Array<{ value: string; label: string; disabled?: boolean; meta?: string }>) {
  const seen = new Set<string>();
  return options.filter((opt) => {
    const key = opt.value.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
