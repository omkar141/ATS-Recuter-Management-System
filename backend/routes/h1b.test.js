import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createH1BRouter } from "./h1b.js";

test("rejects non-admin users before querying any H1B case data", async () => {
  const app = express();
  app.use("/h1b", createH1BRouter(
    { execute: async () => { throw new Error("Restricted query must not run."); } },
    (req, _res, next) => {
      req.session = { user: { id: "ordinary-user", name: "Recruiter", role: "user" } };
      next();
    },
  ));
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/h1b/lookups`);
    assert.equal(response.status, 403);
    assert.match((await response.json()).message, /restricted to administrators/i);
  } finally {
    server.close();
  }
});
