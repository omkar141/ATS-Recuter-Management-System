"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, SlidersHorizontal, Trash2, X } from "lucide-react";
import { getFormConfig, getMasterData, resetFormConfig, saveFormConfig } from "@/lib/ats-api";
import type { FormFieldConfig, FormFieldType, MasterDataOption } from "@/lib/ats-data";
import { ToggleSwitch } from "@/components/ui/smart-controls";

const MODULES = [
  "Clients & Vendors",
  "Candidates",
  "Requirements",
  "Submissions",
  "Interviews",
  "Offers",
  "Bench",
  "Hotlists",
  "H1B",
] as const;

const FIELD_TYPES: Array<{ value: FormFieldType; label: string }> = [
  { value: "text", label: "Short text" },
  { value: "textarea", label: "Long text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "url", label: "Website URL" },
  { value: "file", label: "File upload" },
  { value: "select", label: "Dropdown (single select)" },
  { value: "multiselect", label: "Multi-select (pills / chips)" },
  { value: "toggle", label: "Yes / No switch" },
];

function slugifyKey(label: string) {
  const cleaned = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48);
  return cleaned ? `cf_${cleaned}` : `cf_field_${Date.now().toString(36)}`;
}

export function FormBuilder({ onConfigSaved }: { onConfigSaved?: (moduleName: string) => void | Promise<void> }) {
  const [selectedModule, setSelectedModule] = useState<string>("Candidates");
  const [fields, setFields] = useState<FormFieldConfig[]>([]);
  const [removedFields, setRemovedFields] = useState<string[]>([]);
  const [masterData, setMasterData] = useState<Record<string, MasterDataOption[]>>({});
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // New custom field draft
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newType, setNewType] = useState<FormFieldType>("text");
  const [newSection, setNewSection] = useState("Custom fields");
  const [newRequired, setNewRequired] = useState(false);
  const [newAllowSpecial, setNewAllowSpecial] = useState(true);
  const [newOptionsText, setNewOptionsText] = useState("");
  const [newOptionValue, setNewOptionValue] = useState("");

  useEffect(() => {
    let active = true;
    getMasterData(true)
      .then((data: Record<string, MasterDataOption[]>) => { if (active) setMasterData(data); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getFormConfig(selectedModule)
      .then((config) => {
        if (!active) return;
        setFields(config.fields);
        setRemovedFields(config.removedFields ?? []);
        setExpandedKey(null);
        setError("");
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load form configuration.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [selectedModule]);

  function selectModule(moduleName: string) {
    if (moduleName === selectedModule) return;
    setIsLoading(true);
    setNotice("");
    setError("");
    setSelectedModule(moduleName);
  }

  function updateField(key: string, patch: Partial<FormFieldConfig>) {
    setFields((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
    setNotice("");
  }

  function moveField(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    setFields((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((item, idx) => ({ ...item, order: idx }));
    });
    setNotice("");
  }

  function removeField(key: string) {
    setFields((current) => current.filter((item) => item.key !== key).map((item, idx) => ({ ...item, order: idx })));
    if (fields.some((item) => item.key === key && item.builtIn)) {
      setRemovedFields((current) => [...new Set([...current, key])]);
    }
    if (expandedKey === key) setExpandedKey(null);
    setNotice("Field removed from this form. Save configuration to publish the change.");
  }

  function addCustomField() {
    const label = newLabel.trim();
    if (!label) {
      setError("Enter a label for the new field.");
      return;
    }
    let key = slugifyKey(label);
    let suffix = 2;
    while (fields.some((item) => item.key === key)) {
      key = `${slugifyKey(label)}_${suffix}`;
      suffix += 1;
    }
    const rawOptions = newOptionsText.split(",").map((v) => v.trim()).filter(Boolean);
    const dedupedOptions = [...new Set(rawOptions)];
    if (rawOptions.length !== new Set(rawOptions.map((v) => v.toLowerCase())).size) {
      setError("Custom dropdown options contain duplicate values.");
      return;
    }

    const added: FormFieldConfig = {
      key,
      label,
      section: newSection.trim() || "Custom fields",
      type: newType,
      builtIn: false,
      order: fields.length,
      visible: true,
      required: newRequired,
      allowSpecialChars: newAllowSpecial,
      minLength: null,
      maxLength: newType === "textarea" ? 2000 : newType === "text" ? 200 : null,
      pattern: "",
      patternMessage: "",
      placeholder: "",
      helpText: "",
      readOnlyRoles: [],
      hiddenRoles: [],
      optionsSource: null,
      options: newType === "select" || newType === "multiselect" ? dedupedOptions : [],
    };
    setFields((current) => [...current, added]);
    setExpandedKey(key);
    setShowAddForm(false);
    setNewLabel("");
    setNewType("text");
    setNewSection("Custom fields");
    setNewRequired(false);
    setNewAllowSpecial(true);
    setNewOptionsText("");
    setNewOptionValue("");
    setError("");
    setNotice("Custom field added. Click Save configuration to publish it.");
  }

  async function save() {
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveFormConfig(selectedModule, fields, removedFields);
      setFields(saved.fields);
      setRemovedFields(saved.removedFields ?? []);
      setNotice(`${selectedModule} form configuration saved (v${saved.version}).`);
      await onConfigSaved?.(selectedModule);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save form configuration.");
    } finally {
      setIsSaving(false);
    }
  }

  async function reset() {
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      const defaults = await resetFormConfig(selectedModule);
      setFields(defaults.fields);
      setRemovedFields(defaults.removedFields ?? []);
      setExpandedKey(null);
      setNotice(`${selectedModule} form reset to default settings.`);
      await onConfigSaved?.(selectedModule);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset form configuration.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="form-builder">
      <div className="form-builder-module-picker">
        <label htmlFor="form-builder-module">Configure module</label>
        <select id="form-builder-module" value={selectedModule} onChange={(event) => selectModule(event.target.value)}>
          {MODULES.map((mod) => (
            <option key={mod} value={mod}>{mod}</option>
          ))}
        </select>
        <span>{MODULES.length} configurable modules</span>
      </div>
      <div className="form-builder-toolbar">
        <div>
          <h2><SlidersHorizontal size={16} /> {selectedModule} form fields</h2>
          <p>Rename labels, toggle mandatory &amp; special-character rules, control recruiter permissions, reorder fields, or add custom fields.</p>
        </div>
        <div className="form-builder-actions">
          <button type="button" className="secondary-button" onClick={() => setShowAddForm((v) => !v)}>
            <Plus size={15} /> Add custom field
          </button>
          <button type="button" className="secondary-button" disabled={isSaving || isLoading} onClick={() => void reset()}>
            <RotateCcw size={14} /> Reset defaults
          </button>
          <button type="button" className="primary-button" disabled={isSaving || isLoading} onClick={() => void save()}>
            <Save size={15} /> {isSaving ? "Saving…" : "Save configuration"}
          </button>
        </div>
      </div>

      <p className="fb-admin-hint">Dropdown values are managed with each field below. Remove built-in fields from this module’s form, or restore defaults at any time.</p>

      {error && <p className="auth-form-error" role="alert">{error}</p>}
      {notice && <p className="company-form-success" role="status">{notice}</p>}

      {showAddForm && (
        <section className="fb-add-card">
          <h3>Create custom field for {selectedModule}</h3>
          <div className="company-form-grid">
            <label className="company-form-field">
              <span>Field label <b>*</b></span>
              <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="e.g. Portfolio link, Clearance expiry" maxLength={100} />
            </label>
            <label className="company-form-field">
              <span>Field type</span>
              <select value={newType} onChange={(e) => setNewType(e.target.value as FormFieldType)}>
                {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="company-form-field">
              <span>Section heading</span>
              <input value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="e.g. Custom fields" maxLength={80} />
            </label>
            {(newType === "select" || newType === "multiselect") && <FieldOptionsEditor
              options={newOptionsText.split(",").map((option) => option.trim()).filter(Boolean)}
              value={newOptionValue}
              onValueChange={setNewOptionValue}
              onAdd={() => {
                const option = newOptionValue.trim();
                const current = newOptionsText.split(",").map((item) => item.trim()).filter(Boolean);
                if (!option || current.some((item) => item.toLowerCase() === option.toLowerCase())) return;
                setNewOptionsText([...current, option].join(", "));
                setNewOptionValue("");
              }}
              onRemove={(option) => setNewOptionsText(newOptionsText.split(",").map((item) => item.trim()).filter((item) => item && item !== option).join(", "))}
            />}
            <div className="company-form-field">
              <ToggleSwitch label="Mandatory (required)" checked={newRequired} onChange={setNewRequired} />
            </div>
            {["text", "textarea"].includes(newType) && (
              <div className="company-form-field">
                <ToggleSwitch label="Allow special characters" checked={newAllowSpecial} onChange={setNewAllowSpecial} />
              </div>
            )}
          </div>
          <div className="fb-add-footer">
            <button type="button" className="secondary-button" onClick={() => setShowAddForm(false)}>Cancel</button>
            <button type="button" className="primary-button" onClick={addCustomField}><Plus size={14} /> Add field</button>
          </div>
        </section>
      )}

      {isLoading ? (
        <p className="company-empty-state">Loading form fields…</p>
      ) : (
        <div className="fb-field-list">
          {fields.map((item, index) => {
            const expanded = expandedKey === item.key;
            const rolePerm = item.hiddenRoles.includes("user")
              ? "hidden"
              : item.readOnlyRoles.includes("user")
                ? "readonly"
                : "editable";

            return (
              <div className={`fb-field-card ${!item.visible ? "fb-field-hidden" : ""}`} key={item.key}>
                <div className="fb-field-row">
                  <div className="fb-order-btns">
                    <button type="button" className="icon-button" disabled={index === 0} onClick={() => moveField(index, -1)} aria-label={`Move ${item.label} up`}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className="icon-button" disabled={index === fields.length - 1} onClick={() => moveField(index, 1)} aria-label={`Move ${item.label} down`}>
                      <ArrowDown size={14} />
                    </button>
                  </div>
                  <button type="button" className="fb-field-summary" onClick={() => setExpandedKey(expanded ? null : item.key)}>
                    <span className="fb-field-title">
                      <strong>{item.label}</strong>
                      <code className="fb-key-badge">{item.key}</code>
                      <span className={`fb-origin-badge ${item.builtIn ? "builtin" : "custom"}`}>
                        {item.builtIn ? "Built-in" : "Custom"}
                      </span>
                    </span>
                    <span className="fb-field-meta">
                      <span>{item.section}</span>
                      <span>{item.type}</span>
                      {item.required && <span className="fb-flag required">Required</span>}
                      {!item.allowSpecialChars && ["text", "textarea"].includes(item.type) && (
                        <span className="fb-flag warn">No special chars</span>
                      )}
                      {!item.visible && <span className="fb-flag muted">Hidden</span>}
                      {rolePerm === "readonly" && <span className="fb-flag info">Read-only (Recruiter)</span>}
                      {rolePerm === "hidden" && <span className="fb-flag warn">Admin only</span>}
                    </span>
                  </button>
                  <div className="fb-row-actions">
                    <button type="button" className="secondary-button" onClick={() => setExpandedKey(expanded ? null : item.key)}>
                      {expanded ? "Done" : "Configure"}
                    </button>
                    <button type="button" className="icon-button fb-delete-field" aria-label={`Remove ${item.label} from form`} onClick={() => removeField(item.key)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="fb-field-editor">
                    <div className="company-form-grid">
                      <label className="company-form-field">
                        <span>Display label</span>
                        <input value={item.label} maxLength={100} onChange={(e) => updateField(item.key, { label: e.target.value })} />
                      </label>
                      <label className="company-form-field">
                        <span>Field type</span>
                        <select value={item.type} onChange={(e) => updateField(item.key, { type: e.target.value as FormFieldType, optionsSource: null, options: (e.target.value === "select" || e.target.value === "multiselect") ? item.options : [] })}>
                          {FIELD_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                        </select>
                      </label>
                      <label className="company-form-field">
                        <span>Section</span>
                        <input value={item.section} maxLength={80} onChange={(e) => updateField(item.key, { section: e.target.value })} />
                      </label>
                      {(item.type === "select" || item.type === "multiselect") && <FieldOptionsEditor
                        options={item.optionsSource ? (masterData[item.optionsSource] ?? []).filter((option) => option.is_active).map((option) => option.value) : item.options}
                        value={newOptionValue}
                        onValueChange={setNewOptionValue}
                        onAdd={() => {
                          const option = newOptionValue.trim();
                          const current = item.optionsSource ? (masterData[item.optionsSource] ?? []).filter((row) => row.is_active).map((row) => row.value) : item.options;
                          if (!option || current.some((value) => value.toLowerCase() === option.toLowerCase())) return;
                          updateField(item.key, { optionsSource: null, options: [...current, option] });
                          setNewOptionValue("");
                        }}
                        onRemove={(option) => updateField(item.key, { optionsSource: null, options: (item.optionsSource ? (masterData[item.optionsSource] ?? []).filter((row) => row.is_active).map((row) => row.value) : item.options).filter((value) => value !== option) })}
                      />}
                      <label className="company-form-field">
                        <span>Placeholder</span>
                        <input value={item.placeholder} maxLength={150} onChange={(e) => updateField(item.key, { placeholder: e.target.value })} />
                      </label>
                      <label className="company-form-field">
                        <span>Help text</span>
                        <input value={item.helpText} maxLength={240} onChange={(e) => updateField(item.key, { helpText: e.target.value })} />
                      </label>
                      <label className="company-form-field">
                        <span>Minimum length</span>
                        <input
                          type="number"
                          min={0}
                          max={20000}
                          value={item.minLength ?? ""}
                          onChange={(e) => updateField(item.key, { minLength: e.target.value === "" ? null : Number(e.target.value) })}
                        />
                      </label>
                      <label className="company-form-field">
                        <span>Maximum length</span>
                        <input
                          type="number"
                          min={1}
                          max={50000}
                          value={item.maxLength ?? ""}
                          onChange={(e) => updateField(item.key, { maxLength: e.target.value === "" ? null : Number(e.target.value) })}
                        />
                      </label>
                      <label className="company-form-field">
                        <span>Custom regex pattern (optional)</span>
                        <input value={item.pattern} maxLength={200} placeholder="e.g. ^[A-Z0-9-]+$" onChange={(e) => updateField(item.key, { pattern: e.target.value })} />
                      </label>
                      <label className="company-form-field">
                        <span>Custom error message</span>
                        <input value={item.patternMessage} maxLength={200} placeholder="Shown when pattern does not match" onChange={(e) => updateField(item.key, { patternMessage: e.target.value })} />
                      </label>
                      <div className="company-form-field">
                        <span>Recruiter role permission</span>
                        <div className="segmented-control" role="group" aria-label="Recruiter permission">
                          {(["editable", "readonly", "hidden"] as const).map((perm) => (
                            <button
                              key={perm}
                              type="button"
                              className={rolePerm === perm ? "active" : ""}
                              onClick={() => updateField(item.key, {
                                readOnlyRoles: perm === "readonly" ? ["user"] : [],
                                hiddenRoles: perm === "hidden" ? ["user"] : [],
                              })}
                            >
                              {perm === "editable" ? "Editable" : perm === "readonly" ? "Read-only" : "Hidden"}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="company-form-field fb-toggles">
                        <ToggleSwitch label="Visible on form" checked={item.visible} onChange={(visible) => updateField(item.key, { visible })} />
                        <ToggleSwitch label="Mandatory (required)" checked={item.required} onChange={(required) => updateField(item.key, { required })} />
                        {["text", "textarea"].includes(item.type) && (
                          <ToggleSwitch
                            label="Allow special characters"
                            description="When off, only letters, numbers, and spaces are allowed."
                            checked={item.allowSpecialChars}
                            onChange={(allowSpecialChars) => updateField(item.key, { allowSpecialChars })}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FieldOptionsEditor({ options, value, onValueChange, onAdd, onRemove }: {
  options: string[];
  value: string;
  onValueChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (option: string) => void;
}) {
  return <div className="company-form-field fb-options-editor">
    <span>Dropdown values</span>
    <div className="fb-option-add"><input value={value} maxLength={255} placeholder="Type an option" onChange={(event) => onValueChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onAdd(); } }} /><button type="button" className="secondary-button" onClick={onAdd}><Plus size={14} /> Add value</button></div>
    <div className="fb-option-list">{options.map((option) => <span className="fb-option-chip" key={option}>{option}<button type="button" aria-label={`Remove dropdown value ${option}`} onClick={() => onRemove(option)}><X size={12} /></button></span>)}</div>
    {options.length === 0 && <small className="fb-option-empty">Add at least one value so this dropdown is useful.</small>}
  </div>;
}
