import test from "node:test";
import assert from "node:assert/strict";
import { requireModuleAccess } from "./require-auth.js";

function run(permission, moduleName, action, method = "GET") {
  let statusCode = 200;
  let body = null;
  let passed = false;
  const middleware = requireModuleAccess(moduleName, () => action);
  middleware(
    { accessPermissions: permission, method, session: { user: { role: "user" } } },
    { status(code) { statusCode = code; return this; }, json(value) { body = value; return this; } },
    () => { passed = true; },
  );
  return { statusCode, body, passed };
}

test("enforces assigned module actions and preserves manage access", () => {
  assert.equal(run({ Candidates: ["view"] }, "Candidates", "view").passed, true);
  assert.equal(run({ Candidates: ["view"] }, "Candidates", "edit").statusCode, 403);
  assert.equal(run({ Candidates: ["manage"] }, "Candidates", "delete").passed, true);
});

test("denies unassigned access and preserves administrator access", () => {
  assert.equal(run({}, "Candidates", "delete").statusCode, 403);
  let passed = false;
  requireModuleAccess("H1B")({ accessPermissions: {}, method: "GET", session: { user: { role: "admin" } } }, {}, () => { passed = true; });
  assert.equal(passed, true);
});
