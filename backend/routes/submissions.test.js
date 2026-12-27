import test from "node:test";
import assert from "node:assert/strict";
import { validateSubmission } from "./submissions.js";

test("requires candidate, requirement, pay rate, resume, client contact, and stage on a submitted record", () => {
  const errors = validateSubmission({}, false);
  for (const key of ["candidate_id", "requirement_id", "engagement_type", "pay_rate", "resume_file", "client_contact_id", "stage"]) {
    assert.ok(errors[key], `${key} should be required`);
  }
  assert.deepEqual(validateSubmission({}, true), {});
});

test("rejects unsupported workflow values and out-of-range screening scores", () => {
  const errors = validateSubmission({
    engagement_type: "Unknown",
    submit_mode: "Text",
    rtr_status: "Approved",
    stage: "Unknown",
    tech_rating: 6,
    comm_rating: 2.5,
  }, true);
  for (const key of ["engagement_type", "submit_mode", "rtr_status", "stage", "tech_rating", "comm_rating"]) {
    assert.ok(errors[key], `${key} should be invalid`);
  }
});
