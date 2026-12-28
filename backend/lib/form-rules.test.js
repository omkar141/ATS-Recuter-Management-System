import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultFormConfig } from "../db/form-defaults.js";
import {
  applyFieldPermissions,
  normalizeFormConfig,
  validateFormConfigPayload,
  validateValuesAgainstFormConfig,
} from "./form-rules.js";

test("rejects duplicate dropdown options and invalid regex patterns in form config", () => {
  const defaults = getDefaultFormConfig("Candidates");
  const withDuplicate = [
    ...defaults.fields,
    {
      key: "cf_source_detail",
      label: "Source detail",
      section: "Custom",
      type: "select",
      options: ["LinkedIn", "linkedin"],
    },
  ];
  assert.match(validateFormConfigPayload("Candidates", { fields: withDuplicate }).error, /duplicate/i);

  const withBadRegex = [
    ...defaults.fields,
    {
      key: "cf_badge",
      label: "Badge code",
      section: "Custom",
      type: "text",
      pattern: "[unclosed",
    },
  ];
  assert.match(validateFormConfigPayload("Candidates", { fields: withBadRegex }).error, /regular expression/i);
});

test("allows built-in field types and removals to be customized in the form builder", () => {
  const defaults = getDefaultFormConfig("Candidates");
  const fields = defaults.fields
    .filter((field) => field.key !== "middle_name")
    .map((field) => field.key === "source" ? { ...field, type: "select", optionsSource: null, options: ["Referral", "Website"] } : field);
  const validated = validateFormConfigPayload("Candidates", { fields, removedFields: ["middle_name"] });
  assert.equal(validated.error, undefined);
  const normalized = normalizeFormConfig("Candidates", { ...validated, version: 2 });
  assert.ok(!normalized.fields.some((field) => field.key === "middle_name"));
  assert.equal(normalized.fields.find((field) => field.key === "source").type, "select");
  assert.deepEqual(normalized.fields.find((field) => field.key === "source").options, ["Referral", "Website"]);
});

test("enforces mandatory, min/max length, special-character, and custom regex rules", () => {
  const config = {
    module: "Candidates",
    version: 2,
    fields: [
      {
        key: "first_name",
        label: "Given name",
        section: "Personal",
        type: "text",
        builtIn: true,
        visible: true,
        required: true,
        allowSpecialChars: false,
        minLength: 2,
        maxLength: 20,
        pattern: "",
        patternMessage: "",
        readOnlyRoles: [],
        hiddenRoles: [],
        order: 0,
      },
      {
        key: "cf_badge_code",
        label: "Badge code",
        section: "Custom",
        type: "text",
        builtIn: false,
        visible: true,
        required: true,
        allowSpecialChars: true,
        minLength: null,
        maxLength: null,
        pattern: "^[A-Z]{2}-\\d{3}$",
        patternMessage: "Use format AB-123.",
        readOnlyRoles: [],
        hiddenRoles: [],
        order: 1,
      },
    ],
  };

  const invalid = validateValuesAgainstFormConfig({
    config,
    data: { first_name: "Ana!@#" },
    customFields: { cf_badge_code: "bad" },
    userRole: "user",
    draft: false,
  });
  assert.match(invalid.errors.first_name, /special characters/i);
  assert.equal(invalid.errors["custom_fields.cf_badge_code"], "Use format AB-123.");

  const valid = validateValuesAgainstFormConfig({
    config,
    data: { first_name: "Priya Kapoor" },
    customFields: { cf_badge_code: "AB-123" },
    userRole: "user",
    draft: false,
  });
  assert.deepEqual(valid.errors, {});
  assert.equal(valid.customFields.cf_badge_code, "AB-123");
});

test("protects read-only and hidden fields from modification by non-admin users", () => {
  const config = normalizeFormConfig("Candidates", {
    version: 1,
    fields: [
      {
        key: "source",
        label: "Source",
        builtIn: true,
        readOnlyRoles: ["user"],
        order: 0,
      },
      {
        key: "cf_internal_score",
        label: "Internal score",
        type: "number",
        builtIn: false,
        hiddenRoles: ["user"],
        order: 1,
      },
    ],
  });

  const protectedResult = applyFieldPermissions({
    config,
    data: { source: "Tampered" },
    customFields: { cf_internal_score: 99 },
    previousData: { source: "Referral" },
    previousCustomFields: { cf_internal_score: 42 },
    userRole: "user",
  });
  assert.equal(protectedResult.data.source, "Referral");
  assert.equal(protectedResult.customFields.cf_internal_score, 42);

  const adminResult = applyFieldPermissions({
    config,
    data: { source: "Direct Sourcing" },
    customFields: { cf_internal_score: 99 },
    previousData: { source: "Referral" },
    previousCustomFields: { cf_internal_score: 42 },
    userRole: "admin",
  });
  assert.equal(adminResult.data.source, "Direct Sourcing");
  assert.equal(adminResult.customFields.cf_internal_score, 99);
});

test("accepts configured custom file uploads only when an uploaded document reference is saved", () => {
  const configResult = validateFormConfigPayload("Candidates", {
    fields: [
      ...getDefaultFormConfig("Candidates").fields,
      { key: "cf_portfolio_file", label: "Portfolio file", section: "Documents", type: "file", required: true },
    ],
  });
  assert.equal(configResult.error, undefined);

  const config = normalizeFormConfig("Candidates", { fields: configResult.fields });
  const invalid = validateValuesAgainstFormConfig({
    config,
    data: {},
    customFields: { cf_portfolio_file: "https://example.com/file.pdf" },
    userRole: "user",
    draft: true,
  });
  assert.match(invalid.errors["custom_fields.cf_portfolio_file"], /uploaded file/i);

  const uploaded = { id: "upload-123", name: "portfolio.pdf", mimeType: "application/pdf", size: 12 };
  const valid = validateValuesAgainstFormConfig({ config, data: {}, customFields: { cf_portfolio_file: uploaded }, userRole: "user", draft: true });
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.customFields.cf_portfolio_file, uploaded);
});
