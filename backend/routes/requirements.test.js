import test from "node:test";
import assert from "node:assert/strict";
import { validateRequirement } from "./requirements.js";

test("validates required fields for a submitted Requirement but permits incomplete drafts", () => {
  const active = validateRequirement({}, [], false);
  assert.deepEqual(
    Object.keys(active.errors).sort(),
    ["client_id", "engagement_types", "openings", "owner_id", "status", "title", "work_mode"],
  );
  assert.deepEqual(validateRequirement({}, [], true).errors, {});
});

test("enforces recruiter uniqueness and a 100 percent credit total", () => {
  const assigned = [
    { user_id: "one", role: "Lead", credit_pct: 60 },
    { user_id: "two", role: "Support", credit_pct: 39.99 },
  ];
  assert.equal(validateRequirement({}, assigned, true).errors.recruiters, "Recruiter credit totals must equal 100%.");
  assert.equal(validateRequirement({}, [
    { user_id: "one", role: "Lead", credit_pct: 50 },
    { user_id: "one", role: "Support", credit_pct: 50 },
  ], true).errors.recruiters, "A recruiter can only be assigned once.");
});

test("rejects invalid date, numeric ranges, and unsupported engagement types", () => {
  const result = validateRequirement({
    received_on: "2025-02-30",
    min_exp: 8,
    max_exp: 4,
    openings: 0,
    engagement_types: ["Unapproved"],
  }, [], true);
  assert.ok(result.errors.received_on);
  assert.ok(result.errors.max_exp);
  assert.ok(result.errors.openings);
  assert.ok(result.errors.engagement_types);
});
