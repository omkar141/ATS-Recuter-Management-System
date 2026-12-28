"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, ListChecks, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { addMasterData, getMasterData, updateMasterData } from "@/lib/ats-api";
import type { MasterDataOption } from "@/lib/ats-data";
import { FormBuilder } from "@/components/admin/form-builder";

export function MasterDataManager({ onConfigSaved }: { onConfigSaved?: (moduleName: string) => void }) {
  const [adminTab, setAdminTab] = useState<"forms" | "lists">("forms");
  const [lists, setLists] = useState<Record<string, MasterDataOption[]>>({});
  const [listKey, setListKey] = useState("");
  const [value, setValue] = useState("");
  const [label, setLabel] = useState("");
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  async function reload() {
    try {
      setLists(await getMasterData(true));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load master data.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let current = true;
    getMasterData(true)
      .then((options) => { if (current) setLists(options); })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : "Could not load master data."); })
      .finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, []);

  async function createValue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const normalizedKey = listKey.trim().toLowerCase();
    const normalizedValue = value.trim();
    const normalizedLabel = (label.trim() || normalizedValue);
    const existing = lists[normalizedKey] ?? [];
    const duplicate = existing.some(
      (opt) => opt.value.toLowerCase() === normalizedValue.toLowerCase() || opt.label.toLowerCase() === normalizedLabel.toLowerCase(),
    );
    if (duplicate) {
      setError(`"${normalizedValue}" or "${normalizedLabel}" already exists in ${normalizedKey}. Duplicate dropdown values are not allowed.`);
      return;
    }

    setBusyId("create");
    try {
      await addMasterData(normalizedKey, normalizedValue, normalizedLabel);
      setValue("");
      setLabel("");
      setNotice("Dropdown value added.");
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this value.");
    } finally {
      setBusyId("");
    }
  }

  async function updateOption(option: MasterDataOption, changes: { label?: string; is_active?: boolean }) {
    setBusyId(option.id);
    setError("");
    try {
      await updateMasterData(option.id, changes);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this value.");
    } finally {
      setBusyId("");
    }
  }

  const keys = Object.keys(lists).sort();
  const filteredKeys = keys.filter((key) => key.toLowerCase().includes(filter.toLowerCase())
    || lists[key].some((option) => `${option.label} ${option.value}`.toLowerCase().includes(filter.toLowerCase())));

  return (
    <section className="master-data-page">
      <div className="module-heading">
        <div>
          <div className="breadcrumb">Workspace <span>›</span> Administration</div>
          <h1>Workspace configuration</h1>
          <p>Customize module forms, field rules &amp; permissions, and manage dropdown lists without duplicates.</p>
        </div>
        {adminTab === "lists" && (
          <button
            type="button"
            className="secondary-button"
            onClick={() => { setIsLoading(true); void reload().finally(() => setIsLoading(false)); }}
            disabled={isLoading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        )}
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Administration sections">
        <button type="button" role="tab" aria-selected={adminTab === "forms"} className={adminTab === "forms" ? "active" : ""} onClick={() => setAdminTab("forms")}>
          <SlidersHorizontal size={15} /> Form Builder &amp; Permissions
        </button>
        <button type="button" role="tab" aria-selected={adminTab === "lists"} className={adminTab === "lists" ? "active" : ""} onClick={() => setAdminTab("lists")}>
          <ListChecks size={15} /> Dropdown Lists (Master Data)
        </button>
      </div>

      {adminTab === "forms" ? (
        <FormBuilder onConfigSaved={onConfigSaved} />
      ) : (
        <>
          <form className="master-data-create" onSubmit={(event) => void createValue(event)}>
            <label>
              <span>List key <b>*</b></span>
              <input
                required
                maxLength={80}
                pattern="[a-z][a-z0-9_]{1,79}"
                list="master-data-list-keys"
                value={listKey}
                onChange={(event) => setListKey(event.target.value)}
                placeholder="e.g. company_type"
              />
              <datalist id="master-data-list-keys">{keys.map((key) => <option key={key} value={key} />)}</datalist>
            </label>
            <label>
              <span>Value <b>*</b></span>
              <input required maxLength={255} value={value} onChange={(event) => setValue(event.target.value)} placeholder="e.g. Direct client" />
            </label>
            <label>
              <span>Display label</span>
              <input maxLength={255} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Defaults to value" />
            </label>
            <button type="submit" className="primary-button" disabled={busyId === "create"}>
              <Plus size={15} /> Add value
            </button>
          </form>
          <div className="master-data-toolbar">
            <input aria-label="Filter master data" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter lists and values…" />
            <span>{keys.length} lists</span>
          </div>
          {error && <p className="auth-form-error" role="alert">{error}</p>}
          {notice && <p className="company-form-success" role="status">{notice}</p>}
          {isLoading ? (
            <p className="company-empty-state">Loading master data…</p>
          ) : filteredKeys.length === 0 ? (
            <p className="company-empty-state">No master data values match the filter.</p>
          ) : (
            <div className="master-data-lists">
              {filteredKeys.map((key) => {
                const seen = new Set<string>();
                const duplicateIds = new Set<string>();
                for (const opt of lists[key]) {
                  const norm = opt.label.trim().toLowerCase();
                  if (seen.has(norm)) duplicateIds.add(opt.id);
                  else seen.add(norm);
                }
                return (
                  <details className="master-data-list" key={key} open>
                    <summary>
                      <strong>{key}</strong>
                      <span>
                        {duplicateIds.size > 0 && (
                          <span className="fb-flag warn" style={{ marginRight: 8 }}>
                            <AlertTriangle size={11} /> {duplicateIds.size} duplicate label{duplicateIds.size === 1 ? "" : "s"}
                          </span>
                        )}
                        {lists[key].filter((option) => option.is_active).length} active / {lists[key].length} total
                      </span>
                    </summary>
                    <div className="master-data-options">
                      {lists[key]
                        .filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(filter.toLowerCase()))
                        .map((option) => (
                          <MasterDataRow
                            key={option.id}
                            option={option}
                            busy={busyId === option.id}
                            duplicate={duplicateIds.has(option.id)}
                            onSave={(changes) => void updateOption(option, changes)}
                          />
                        ))}
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MasterDataRow({
  option,
  busy,
  duplicate,
  onSave,
}: {
  option: MasterDataOption;
  busy: boolean;
  duplicate: boolean;
  onSave: (changes: { label?: string; is_active?: boolean }) => void;
}) {
  const [label, setLabel] = useState(option.label);
  return (
    <div className={`master-data-row ${option.is_active ? "" : "inactive"}`}>
      <code>
        {option.value}
        {duplicate && <span className="fb-flag warn" style={{ marginLeft: 6 }}>Duplicate</span>}
      </code>
      <input aria-label={`Display label for ${option.value}`} value={label} maxLength={255} onChange={(event) => setLabel(event.target.value)} />
      <button type="button" className="secondary-button" disabled={busy || !label.trim() || label === option.label} onClick={() => onSave({ label: label.trim() })}>
        Save label
      </button>
      <button type="button" className="text-button" disabled={busy} onClick={() => onSave({ is_active: !option.is_active })}>
        {option.is_active ? "Deactivate" : "Reactivate"}
      </button>
    </div>
  );
}
