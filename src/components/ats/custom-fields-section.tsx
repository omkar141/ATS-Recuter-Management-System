"use client";

import { useState } from "react";
import { FileUp, X } from "lucide-react";
import type { CustomFieldValues, FormConfig, FormFieldConfig, MasterDataOption } from "@/lib/ats-data";
import { customFieldsFor, isFieldReadOnly } from "@/lib/form-config-utils";
import { PillMultiSelect, SearchableMultiSelect, SearchableSelect, ToggleSwitch } from "@/components/ui/smart-controls";
import { downloadDocument, uploadDocument } from "@/lib/ats-api";
import type { RecordFile } from "@/lib/ats-data";

function asText(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function optionsFor(field: FormFieldConfig, masterData: Record<string, MasterDataOption[]>) {
  if (field.optionsSource && masterData[field.optionsSource]?.length) {
    return masterData[field.optionsSource].map((opt) => ({ value: opt.value, label: opt.label }));
  }
  return field.options.map((value) => ({ value, label: value }));
}

export function CustomFieldsSection({
  formConfig,
  userRole,
  masterData,
  values,
  errors,
  onChange,
}: {
  formConfig: FormConfig | null | undefined;
  userRole: string;
  masterData: Record<string, MasterDataOption[]>;
  values: CustomFieldValues;
  errors: Record<string, string>;
  onChange: (key: string, value: unknown) => void;
}) {
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const fields = customFieldsFor(formConfig, userRole);
  if (fields.length === 0) return null;

  const grouped = new Map<string, FormFieldConfig[]>();
  for (const item of fields) {
    const section = item.section || "Custom fields";
    const list = grouped.get(section) ?? [];
    list.push(item);
    grouped.set(section, list);
  }

  return (
    <>
      {[...grouped.entries()].map(([sectionName, sectionFields]) => (
        <details className="company-form-section" open key={`custom-${sectionName}`}>
          <summary>{sectionName} <span>Custom fields</span></summary>
          <div className="company-form-grid">
            {sectionFields.map((field) => {
              const readOnly = isFieldReadOnly(field, userRole);
              const error = errors[`custom_fields.${field.key}`];
              const options = optionsFor(field, masterData);
              const current = values[field.key];

              if (field.type === "toggle") {
                return (
                  <div className="company-form-field" key={field.key}>
                    <ToggleSwitch
                      label={`${field.label}${field.required ? " *" : ""}`}
                      description={field.helpText || undefined}
                      checked={current === true}
                      disabled={readOnly}
                      onChange={(next) => onChange(field.key, next)}
                    />
                    {error && <small className="field-error" role="alert">{error}</small>}
                  </div>
                );
              }

              if (field.type === "file") {
                const file = current && typeof current === "object" && "id" in current && "name" in current
                  ? current as RecordFile
                  : null;
                return (
                  <div className="company-form-field custom-file-field" key={field.key}>
                    <span>{field.label}{field.required && <> <b>*</b></>}{readOnly && <small className="field-rule-badge">Read-only</small>}</span>
                    {file ? (
                      <div className="custom-file-attached"><strong>{file.name}</strong><small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
                        {!readOnly && <button type="button" className="text-button" onClick={() => onChange(field.key, null)} aria-label={`Remove ${field.label}`}><X size={14} /> Remove</button>}
                      </div>
                    ) : (
                      <label className={`custom-file-picker ${readOnly ? "disabled" : ""}`}>
                        <FileUp size={16} /><span>{uploading[field.key] ? "Uploading…" : field.placeholder || "Choose a PDF, DOC, DOCX, JPG, or PNG"}</span>
                        <input type="file" disabled={readOnly || uploading[field.key]} accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png" onChange={(event) => {
                          const selected = event.target.files?.[0];
                          if (!selected) return;
                          setUploading((currentState) => ({ ...currentState, [field.key]: true }));
                          setUploadErrors((currentState) => ({ ...currentState, [field.key]: "" }));
                          void uploadDocument(selected).then((uploaded) => onChange(field.key, uploaded)).catch((cause: unknown) => setUploadErrors((currentState) => ({ ...currentState, [field.key]: cause instanceof Error ? cause.message : "Could not upload this file." }))).finally(() => setUploading((currentState) => ({ ...currentState, [field.key]: false })));
                        }} />
                      </label>
                    )}
                    {field.helpText && <small className="company-help">{field.helpText}</small>}
                    {uploadErrors[field.key] && <small className="field-error" role="alert">{uploadErrors[field.key]}</small>}
                    {error && <small className="field-error" role="alert">{error}</small>}
                  </div>
                );
              }

              return (
                <label className="company-form-field" key={field.key}>
                  <span>
                    {field.label}
                    {field.required && <> <b>*</b></>}
                    {!field.allowSpecialChars && ["text", "textarea"].includes(field.type) && (
                      <small className="field-rule-badge">No special chars</small>
                    )}
                    {readOnly && <small className="field-rule-badge">Read-only</small>}
                  </span>
                  {field.type === "textarea" ? (
                    <textarea
                      value={asText(current)}
                      placeholder={field.placeholder || undefined}
                      required={field.required}
                      minLength={field.minLength ?? undefined}
                      maxLength={field.maxLength ?? undefined}
                      disabled={readOnly}
                      aria-invalid={Boolean(error)}
                      onChange={(event) => onChange(field.key, event.target.value)}
                    />
                  ) : field.type === "select" ? (
                    <SearchableSelect
                      options={options}
                      value={asText(current)}
                      placeholder={field.placeholder || `Select ${field.label.toLowerCase()}…`}
                      disabled={readOnly}
                      invalid={Boolean(error)}
                      onChange={(next) => onChange(field.key, next)}
                    />
                  ) : field.type === "multiselect" ? (
                    options.length <= 6 ? (
                      <PillMultiSelect
                        options={options}
                        value={Array.isArray(current) ? current.filter((v): v is string => typeof v === "string") : []}
                        disabled={readOnly}
                        onChange={(next) => onChange(field.key, next)}
                      />
                    ) : (
                      <SearchableMultiSelect
                        options={options}
                        value={Array.isArray(current) ? current.filter((v): v is string => typeof v === "string") : []}
                        placeholder={field.placeholder || `Select ${field.label.toLowerCase()}…`}
                        disabled={readOnly}
                        invalid={Boolean(error)}
                        onChange={(next) => onChange(field.key, next)}
                      />
                    )
                  ) : (
                    <input
                      type={field.type === "phone" ? "tel" : field.type}
                      value={asText(current)}
                      placeholder={field.placeholder || undefined}
                      required={field.required}
                      minLength={field.minLength ?? undefined}
                      maxLength={field.maxLength ?? undefined}
                      disabled={readOnly}
                      aria-invalid={Boolean(error)}
                      onChange={(event) => onChange(
                        field.key,
                        field.type === "number"
                          ? (event.target.value === "" ? null : Number(event.target.value))
                          : event.target.value,
                      )}
                    />
                  )}
                  {field.helpText && <small className="company-help">{field.helpText}</small>}
                  {error && <small className="field-error" role="alert">{error}</small>}
                </label>
              );
            })}
          </div>
        </details>
      ))}
    </>
  );
}

export function CustomFieldsView({
  formConfig,
  values,
  userRole = "user",
}: {
  formConfig: FormConfig | null | undefined;
  values: CustomFieldValues | undefined;
  userRole?: string;
}) {
  if (!values || Object.keys(values).length === 0) return null;
  const fields = formConfig?.fields.filter((f) => !f.builtIn && (userRole === "admin" || !f.hiddenRoles.includes("user"))) ?? [];
  const entries = fields.length > 0
    ? fields.filter((f) => values[f.key] !== undefined && values[f.key] !== null && values[f.key] !== "").map((f) => [f.label, values[f.key]] as const)
    : Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== "");

  if (entries.length === 0) return null;

  return (
    <section className="company-record-section">
      <h3>Custom fields</h3>
      <dl className="company-record-fields">
        {entries.map(([label, val]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {typeof val === "boolean"
                ? (val ? "Yes" : "No")
                  : Array.isArray(val)
                  ? (val.join(", ") || "—")
                    : typeof val === "object" && val !== null && "id" in val && "name" in val
                      ? <button type="button" className="text-button" onClick={() => {
                        const file = val as RecordFile;
                        void downloadDocument(file.id).then((blob) => {
                          const url = URL.createObjectURL(blob);
                          const anchor = document.createElement("a");
                          anchor.href = url; anchor.download = file.name; anchor.click(); URL.revokeObjectURL(url);
                        });
                      }}>{String((val as RecordFile).name)}</button>
                      : String(val)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
