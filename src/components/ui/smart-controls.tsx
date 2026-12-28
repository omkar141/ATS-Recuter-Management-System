"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Minus, Plus, Search, X } from "lucide-react";
import { dedupeOptions } from "@/lib/form-config-utils";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  meta?: string;
};

/** Hook to close popovers when clicking outside */
function useOutsideClose(ref: React.RefObject<HTMLElement | null>, onClose: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    function handleMouseDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [ref, onClose, active]);
}

/**
 * Clickable rounded pill chips for short multi-select lists (e.g., W2, C2C, C2H, FTE).
 */
export function PillMultiSelect({
  options,
  value,
  onChange,
  disabled = false,
  emptyText = "No options configured.",
}: {
  options: SelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  emptyText?: string;
}) {
  const unique = useMemo(() => dedupeOptions(options), [options]);

  if (unique.length === 0) {
    return <p className="smart-empty-hint">{emptyText}</p>;
  }

  return (
    <div className="pill-group" role="group">
      {unique.map((opt) => {
        const active = value.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled || opt.disabled}
            aria-pressed={active}
            className={`pill-chip ${active ? "pill-chip-active" : ""}`}
            onClick={() => {
              if (disabled) return;
              onChange(active ? value.filter((item) => item !== opt.value) : [...value, opt.value]);
            }}
          >
            {active && <Check size={13} strokeWidth={2.6} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Searchable single-select dropdown replacing raw HTML datalists.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option…",
  searchPlaceholder = "Search…",
  disabled = false,
  allowCustom = false,
  invalid = false,
}: {
  options: SelectOption[];
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  allowCustom?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  useOutsideClose(containerRef, () => { setOpen(false); setQuery(""); }, open);

  const unique = useMemo(() => dedupeOptions(options), [options]);
  const selectedLabel = unique.find((opt) => opt.value === value)?.label ?? value;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unique;
    return unique.filter((opt) => `${opt.label} ${opt.value} ${opt.meta ?? ""}`.toLowerCase().includes(q));
  }, [unique, query]);

  const canAddCustom = allowCustom && query.trim().length > 0 && !unique.some((opt) => opt.value.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className={`smart-select ${open ? "smart-select-open" : ""} ${disabled ? "smart-select-disabled" : ""}`} ref={containerRef}>
      <button
        type="button"
        role="combobox"
        aria-controls={listboxId}
        disabled={disabled}
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        className={`smart-select-trigger ${invalid ? "smart-invalid" : ""}`}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={value ? "smart-select-value" : "smart-select-placeholder"}>
          {value ? selectedLabel : placeholder}
        </span>
        <span className="smart-select-icons">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              className="smart-clear-icon"
              aria-label="Clear selection"
              onClick={(event) => {
                event.stopPropagation();
                onChange("");
              }}
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown size={15} className={`smart-chevron ${open ? "rotated" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="smart-dropdown-panel" id={listboxId} role="listbox">
          <div className="smart-dropdown-search">
            <Search size={14} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
            />
          </div>
          <div className="smart-dropdown-list">
            {filtered.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled}
                  role="option"
                  aria-selected={selected}
                  className={`smart-dropdown-option ${selected ? "selected" : ""}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span className="smart-option-copy">
                    <strong>{opt.label}</strong>
                    {opt.meta && <small>{opt.meta}</small>}
                  </span>
                  {selected && <Check size={14} className="smart-check" />}
                </button>
              );
            })}
            {canAddCustom && (
              <button
                type="button"
                className="smart-dropdown-option smart-custom-option"
                onClick={() => {
                  onChange(query.trim());
                  setOpen(false);
                  setQuery("");
                }}
              >
                <Plus size={14} />
                <span>Use &ldquo;{query.trim()}&rdquo;</span>
              </button>
            )}
            {filtered.length === 0 && !canAddCustom && (
              <p className="smart-dropdown-empty">No matching options</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Searchable multi-select dropdown with removable chips for long lists (skills, visa types, audiences).
 */
export function SearchableMultiSelect({
  options,
  value,
  onChange,
  placeholder = "Select options…",
  searchPlaceholder = "Search options…",
  disabled = false,
  invalid = false,
}: {
  options: SelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  useOutsideClose(containerRef, () => { setOpen(false); setQuery(""); }, open);

  const unique = useMemo(() => dedupeOptions(options), [options]);
  const optionMap = useMemo(() => new Map(unique.map((opt) => [opt.value, opt])), [unique]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return unique;
    return unique.filter((opt) => `${opt.label} ${opt.value} ${opt.meta ?? ""}`.toLowerCase().includes(q));
  }, [unique, query]);

  function toggle(optValue: string) {
    if (disabled) return;
    onChange(value.includes(optValue) ? value.filter((item) => item !== optValue) : [...value, optValue]);
  }

  return (
    <div className={`smart-select ${open ? "smart-select-open" : ""} ${disabled ? "smart-select-disabled" : ""}`} ref={containerRef}>
      <div
        role="combobox"
        aria-controls={listboxId}
        tabIndex={disabled ? -1 : 0}
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        className={`smart-multi-trigger ${invalid ? "smart-invalid" : ""}`}
        onClick={() => { if (!disabled) setOpen((current) => !current); }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen((current) => !current);
          }
        }}
      >
        <div className="smart-chips-wrap">
          {value.length === 0 ? (
            <span className="smart-select-placeholder">{placeholder}</span>
          ) : (
            value.map((item) => {
              const label = optionMap.get(item)?.label ?? item;
              return (
                <span className="smart-chip" key={item}>
                  <span>{label}</span>
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onChange(value.filter((entry) => entry !== item));
                      }}
                    >
                      <X size={11} />
                    </button>
                  )}
                </span>
              );
            })
          )}
        </div>
        <span className="smart-select-icons">
          {value.length > 0 && !disabled && (
            <button
              type="button"
              className="smart-clear-icon"
              aria-label="Clear all"
              onClick={(event) => {
                event.stopPropagation();
                onChange([]);
              }}
            >
              <X size={13} />
            </button>
          )}
          <ChevronDown size={15} className={`smart-chevron ${open ? "rotated" : ""}`} />
        </span>
      </div>

      {open && (
        <div className="smart-dropdown-panel" id={listboxId} role="listbox" aria-multiselectable="true">
          <div className="smart-dropdown-search">
            <Search size={14} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
            />
            {value.length > 0 && <span className="smart-count-pill">{value.length} selected</span>}
          </div>
          <div className="smart-dropdown-list">
            {filtered.map((opt) => {
              const selected = value.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled && !selected}
                  role="option"
                  aria-selected={selected}
                  className={`smart-dropdown-option ${selected ? "selected" : ""}`}
                  onClick={() => toggle(opt.value)}
                >
                  <span className={`smart-option-indicator ${selected ? "checked" : ""}`}>
                    {selected && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="smart-option-copy">
                    <strong>{opt.label}</strong>
                    {opt.meta && <small>{opt.meta}</small>}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && <p className="smart-dropdown-empty">No matching options</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Tag-based skill picker with inline years-of-experience stepper (replaces checkbox walls).
 */
export function SkillChipPicker({
  options,
  value,
  onChange,
  disabled = false,
  placeholder = "Add a skill…",
}: {
  options: SelectOption[];
  value: Array<{ name: string; years: number }>;
  onChange: (next: Array<{ name: string; years: number }>) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const unique = useMemo(() => dedupeOptions(options), [options]);
  const selectedNames = useMemo(() => new Set(value.map((item) => item.name)), [value]);
  const availableOptions = useMemo(
    () => unique.filter((opt) => !selectedNames.has(opt.value)),
    [unique, selectedNames],
  );

  function addSkill(name: string) {
    if (!name || selectedNames.has(name)) return;
    onChange([...value, { name, years: 1 }]);
  }

  function updateYears(name: string, years: number) {
    const clamped = Math.max(0, Math.min(50, Number.isFinite(years) ? years : 0));
    onChange(value.map((item) => (item.name === name ? { ...item, years: clamped } : item)));
  }

  return (
    <div className="skill-picker">
      {!disabled && (
        <SearchableSelect
          options={availableOptions}
          value=""
          onChange={addSkill}
          placeholder={placeholder}
          searchPlaceholder="Search skills…"
        />
      )}
      {value.length > 0 && (
        <div className="skill-card-list">
          {value.map((skill) => {
            const label = unique.find((opt) => opt.value === skill.name)?.label ?? skill.name;
            return (
              <div className="skill-card" key={skill.name}>
                <span className="skill-card-name">{label}</span>
                <div className="skill-stepper">
                  <button
                    type="button"
                    disabled={disabled || skill.years <= 0}
                    aria-label={`Decrease ${label} years`}
                    onClick={() => updateYears(skill.name, Math.max(0, skill.years - 1))}
                  >
                    <Minus size={11} />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    disabled={disabled}
                    aria-label={`${label} years`}
                    value={skill.years}
                    onChange={(event) => updateYears(skill.name, Number(event.target.value))}
                  />
                  <span>yrs</span>
                  <button
                    type="button"
                    disabled={disabled || skill.years >= 50}
                    aria-label={`Increase ${label} years`}
                    onClick={() => updateYears(skill.name, Math.min(50, skill.years + 1))}
                  >
                    <Plus size={11} />
                  </button>
                </div>
                {!disabled && (
                  <button
                    type="button"
                    className="skill-remove"
                    aria-label={`Remove ${label}`}
                    onClick={() => onChange(value.filter((item) => item.name !== skill.name))}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Smooth sliding toggle switch for Yes / No boolean fields (replaces checkboxes and Yes/No selects).
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`toggle-row ${checked ? "toggle-on" : ""}`}
      onClick={() => { if (!disabled) onChange(!checked); }}
    >
      <span className="toggle-copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <span className="toggle-state-wrap">
        <span className="toggle-state-text">{checked ? "Yes" : "No"}</span>
        <span className="toggle-track" aria-hidden="true">
          <span className="toggle-thumb" />
        </span>
      </span>
    </button>
  );
}
