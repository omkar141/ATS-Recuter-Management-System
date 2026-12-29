import test from "node:test";
import assert from "node:assert/strict";
import {
  isPgForeignKeyViolation,
  isPgMissingTable,
  isPgUniqueViolation,
  toPostgresSql,
} from "./pg-adapter.js";

test("toPostgresSql converts ? placeholders and backtick identifiers", () => {
  const input = "SELECT `id`, `name` FROM `user` WHERE id = ? AND email = ?";
  assert.equal(
    toPostgresSql(input),
    'SELECT "id", "name" FROM "user" WHERE id = $1 AND email = $2',
  );
});

test("toPostgresSql leaves ? and backticks inside string literals untouched", () => {
  const input = "SELECT * FROM ats_records WHERE detail = 'why? `kept`' AND name = ? AND note = 'it''s ? ok'";
  assert.equal(
    toPostgresSql(input),
    "SELECT * FROM ats_records WHERE detail = 'why? `kept`' AND name = $1 AND note = 'it''s ? ok'",
  );
});

test("error code helpers match both PostgreSQL SQLSTATE and legacy MySQL codes", () => {
  assert.equal(isPgUniqueViolation({ code: "23505" }), true);
  assert.equal(isPgUniqueViolation({ code: "ER_DUP_ENTRY" }), true);
  assert.equal(isPgUniqueViolation({ code: "22P02" }), false);

  assert.equal(isPgMissingTable({ code: "42P01" }), true);
  assert.equal(isPgMissingTable({ code: "ER_NO_SUCH_TABLE" }), true);
  assert.equal(isPgMissingTable({ code: "23505" }), false);

  assert.equal(isPgForeignKeyViolation({ code: "23503" }), true);
  assert.equal(isPgForeignKeyViolation({ code: "ER_ROW_IS_REFERENCED_2" }), true);
  assert.equal(isPgForeignKeyViolation({ code: "42P01" }), false);
});

