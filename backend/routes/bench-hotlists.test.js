import test from "node:test";
import assert from "node:assert/strict";
import { validateBench, validateHotlist } from "./bench-hotlists.js";

test("bench profiles require a saved candidate and valid start date unless saved as a draft", () => {
  const errors = validateBench({ candidate_id: "", bench_start_date: "2026-02-30", status: "Available" }, false);
  assert.ok(errors.candidate_id);
  assert.ok(errors.bench_start_date);
  assert.deepEqual(validateBench({ status: "Available" }, true), {});
});

test("bench profiles reject unsupported statuses and oversized text", () => {
  const errors = validateBench({ status: "Hired", notes: "n".repeat(20001) }, true);
  assert.ok(errors.status);
  assert.ok(errors.notes);
});

test("hotlist scheduling requires a future time and explicit consent", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const errors = validateHotlist({
    title: "Java specialists", candidate_ids: ["candidate-1"], status: "Scheduled",
    scheduled_at: "2025-12-31T12:00", consent_confirmed: false,
  }, false, now);
  assert.ok(errors.scheduled_at);
  assert.ok(errors.consent_confirmed);
});

test("hotlists require unique saved audience selections for a completed campaign", () => {
  const errors = validateHotlist({
    title: "Data engineers", candidate_ids: ["candidate-1", "candidate-1"], status: "Completed",
    consent_confirmed: true,
  }, false);
  assert.ok(errors.candidate_ids);
  assert.deepEqual(validateHotlist({ status: "Draft" }, true), {});
});
