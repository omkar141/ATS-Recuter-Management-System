import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createInterviewsRouter, validateInterview } from "./interviews.js";

test("requires scheduling fields for saved interviews but permits incomplete drafts", () => {
  const errors = validateInterview({}, false);
  for (const key of ["submission_id", "round_no", "type", "interview_date", "start_time", "time_zone", "duration_min", "mode", "status"]) {
    assert.ok(errors[key], `${key} should be required`);
  }
  assert.deepEqual(validateInterview({}, true), {});
});

test("validates future local interview times against the selected time zone", () => {
  const now = new Date("2026-03-08T06:00:00.000Z");
  const errors = validateInterview({
    round_no: 1, type: "Technical", interview_date: "2026-03-08", start_time: "00:30",
    time_zone: "America/New_York", duration_min: 60, mode: "Video",
    meeting_url: "https://meet.example.test/room", status: "Scheduled",
  }, true, now);
  assert.ok(errors.interview_date, "past local time must not be accepted as scheduled");
  const future = validateInterview({
    round_no: 1, type: "Technical", interview_date: "2026-03-08", start_time: "03:30",
    time_zone: "America/New_York", duration_min: 60, mode: "Video",
    meeting_url: "https://meet.example.test/room", status: "Scheduled",
  }, true, now);
  assert.equal(future.interview_date, undefined);
});

test("requires completion scores, notes, result, and next step and checks panel rows", () => {
  const errors = validateInterview({
    status: "Completed", tech_score: 6, comm_score: 3.5,
    panel: [{ name: "Panelist", email: "not-an-email" }],
  }, true);
  for (const key of ["tech_score", "comm_score", "comments", "result", "next_step", "panel.0.email"]) {
    assert.ok(errors[key], `${key} should be invalid`);
  }
  const completed = validateInterview({
    submission_id: "submission-id", round_no: 1, type: "Technical",
    status: "Completed", interview_date: "2020-01-01", start_time: "12:00",
    time_zone: "UTC", duration_min: 60, mode: "Onsite", location: "Office",
    tech_score: 4, comm_score: 4, fit_score: 5,
    comments: "Strong interview", result: "Selected", next_step: "Prepare offer",
  }, false, new Date("2026-01-01"));
  assert.deepEqual(completed, {});
});

test("rejects invalid interview modes, date/time, and non-HTTP meeting links", () => {
  const errors = validateInterview({
    type: "Unknown", interview_date: "2026-02-30", start_time: "25:90", time_zone: "Not/AZone",
    duration_min: 30, mode: "Video", meeting_url: "javascript:alert(1)", status: "Scheduled",
  }, true);
  for (const key of ["type", "interview_date", "start_time", "time_zone", "meeting_url"]) {
    assert.ok(errors[key], `${key} should be invalid`);
  }
});

test("rejects an outdated interview version without writing changes", async () => {
  let writeCount = 0;
  const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (sql) => {
      if (sql.includes("FROM ats_interviews") && sql.includes("FOR UPDATE")) return [[{ version: 2, custom_fields: null }], []];
      writeCount += 1;
      return [{ affectedRows: 1 }, []];
    },
  };
  const app = express();
  app.use(express.json());
  app.use(createInterviewsRouter({ getConnection: async () => connection }, (req, _res, next) => {
    req.session = { user: { id: "u1", name: "Recruiter" } };
    next();
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/interview-id`, {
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
