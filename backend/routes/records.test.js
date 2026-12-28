import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createRecordsRouter } from "./records.js";

function createApp(connection, { role = "admin", permissions } = {}) {
  const app = express();
  app.use("/records", createRecordsRouter({ getConnection: async () => connection }, (req, _res, next) => {
    req.session = { user: { id: "test-user", name: "Test Admin", role } };
    req.accessPermissions = permissions;
    next();
  }));
  return app;
}

async function withServer(app, callback) {
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    await callback(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

function connectionFor(execute) {
  return {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute,
  };
}

test("deletes a standalone specialized record and its activity transactionally", async () => {
  const statements = [];
  const connection = connectionFor(async (sql) => {
    statements.push(sql);
    if (sql.includes("SELECT module FROM ats_records")) return [[{ module: "Hotlists" }], []];
    if (sql.includes("DELETE FROM ats_records")) return [{ affectedRows: 1 }, []];
    if (sql.includes("DELETE FROM ats_record_activity")) return [{ affectedRows: 2 }, []];
    throw new Error(`Unexpected SQL: ${sql}`);
  });

  await withServer(createApp(connection), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/records/hotlist-id`, { method: "DELETE" });
    assert.equal(response.status, 204);
  });
  assert.ok(statements.some((sql) => sql.includes("DELETE FROM ats_records")));
  assert.ok(statements.some((sql) => sql.includes("DELETE FROM ats_record_activity")));
});

test("protects a candidate that is referenced by a submission", async () => {
  const statements = [];
  const connection = connectionFor(async (sql) => {
    statements.push(sql);
    if (sql.includes("SELECT module FROM ats_records")) return [[{ module: "Candidates" }], []];
    if (sql.includes("FROM ats_submissions WHERE candidate_id = ?")) return [[{ total: 1 }], []];
    if (sql.includes("SELECT COUNT(*)")) return [[{ total: 0 }], []];
    throw new Error(`Unexpected SQL: ${sql}`);
  });

  await withServer(createApp(connection), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/records/candidate-id`, { method: "DELETE" });
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /linked to submissions/i);
  });
  assert.equal(statements.some((sql) => sql.includes("DELETE FROM ats_records")), false);
});

test("enforces assigned delete permissions before checking references", async () => {
  let queryCount = 0;
  const connection = connectionFor(async () => {
    queryCount += 1;
    return [[{ module: "Candidates" }], []];
  });

  await withServer(createApp(connection, { role: "user", permissions: { Candidates: ["view", "edit"] } }), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/records/candidate-id`, { method: "DELETE" });
    assert.equal(response.status, 403);
    assert.match((await response.json()).message, /does not allow delete access/i);
  });
  assert.equal(queryCount, 1);
});
