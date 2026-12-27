import test from "node:test";
import assert from "node:assert/strict";
import { decryptH1BPersonal, encryptH1BPersonal, maskH1BPersonal } from "./h1b-crypto.js";

test("encrypts H1B personal values and reveals only masked derivatives by default", () => {
  const priorSecret = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = "test-only-better-auth-secret-with-at-least-32-bytes";
  try {
    const values = { date_of_birth: "1980-01-02", passport_no: "P1234567", ssn: "123-45-6789" };
    const encrypted = encryptH1BPersonal(values);
    assert.equal(JSON.stringify(encrypted).includes(values.ssn), false);
    assert.deepEqual(decryptH1BPersonal(encrypted), values);
    assert.deepEqual(maskH1BPersonal(values), {
      date_of_birth: "••••-••-••",
      passport_no: "••••4567",
      ssn: "•••-••-6789",
    });
  } finally {
    if (priorSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = priorSecret;
  }
});

test("rejects tampered encrypted H1B values", () => {
  const priorSecret = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = "test-only-better-auth-secret-with-at-least-32-bytes";
  try {
    const encrypted = encryptH1BPersonal({ ssn: "123456789" });
    encrypted.data = Buffer.from("tampered").toString("base64");
    assert.throws(() => decryptH1BPersonal(encrypted));
  } finally {
    if (priorSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = priorSecret;
  }
});
