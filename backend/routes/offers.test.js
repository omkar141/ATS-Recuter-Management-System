import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createOffersRouter, validateOffer } from "./offers.js";

test("requires a saved offer's submission, date, engagement, rate unit, and compensation", () => {
  const errors = validateOffer({}, false);
  for (const key of ["submission_id", "offer_date", "engagement_type", "rate_unit", "status", "bill_rate", "pay_rate"]) {
    assert.ok(errors[key], `${key} should be required`);
  }
  assert.deepEqual(validateOffer({}, true), {});
});

test("accepts either hourly pay rate or yearly salary, but not both", () => {
  const base = {
    submission_id: "submission-id", offer_date: "2026-03-01", engagement_type: "W2",
    rate_unit: "hourly", bill_rate: 110, status: "Sent",
  };
  assert.deepEqual(validateOffer({ ...base, pay_rate: 75 }, false), {});
  assert.deepEqual(validateOffer({ ...base, salary: 120000, rate_unit: "yearly" }, false), {});
  assert.ok(validateOffer({ ...base, pay_rate: 75, salary: 120000 }, false).salary);
});

test("validates date ranges, money, status reason, and onboarding rows", () => {
  const errors = validateOffer({
    submission_id: "submission-id", offer_date: "2026-03-01", engagement_type: "W2",
    rate_unit: "hourly", status: "Declined", pay_rate: -1,
    start_date: "2026-06-01", end_date: "2026-05-01", valid_until: "2026-02-01",
    placement_fee_pct: 101, guarantee_days: 1.5,
    onboarding: [
      { item: "", owner: " ", due_date: "2026-02-30", status: "Done", file: { id: 8 } },
    ],
  }, false);
  for (const key of [
    "decline_reason", "pay_rate", "end_date", "valid_until", "placement_fee_pct", "guarantee_days",
    "onboarding.0.item", "onboarding.0.owner", "onboarding.0.due_date", "onboarding.0.status", "onboarding.0.file",
  ]) {
    assert.ok(errors[key], `${key} should be invalid`);
  }
});

test("rejects unsupported workflow values and invalid upload references", () => {
  const errors = validateOffer({
    engagement_type: "Unknown", rate_unit: "monthly", work_mode: "At sea",
    status: "Paid", offer_file: { id: "file-id" }, signed_file: "signed.pdf",
    onboarding: Array.from({ length: 101 }, () => ({ item: "task" })),
  }, true);
  for (const key of ["engagement_type", "rate_unit", "work_mode", "status", "offer_file", "signed_file", "onboarding"]) {
    assert.ok(errors[key], `${key} should be invalid`);
  }
});

test("rejects an outdated offer version without writing changes", async () => {
  let writeCount = 0;
  const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (sql) => {
      if (sql.includes("FROM ats_offers") && sql.includes("FOR UPDATE")) return [[{ version: 2, custom_fields: null }], []];
      writeCount += 1;
      return [{ affectedRows: 1 }, []];
    },
  };
  const app = express();
  app.use(express.json());
  app.use(createOffersRouter({ getConnection: async () => connection }, (req, _res, next) => {
    req.session = { user: { id: "u1", name: "Recruiter" } };
    next();
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/offer-id`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ draft: true, version: 1, data: {} }),
    });
    assert.equal(response.status, 409);
    assert.equal(writeCount, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
