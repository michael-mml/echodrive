import test from "node:test";
import assert from "node:assert/strict";
import { getGoogleClientId } from "./oauth.js";

test("requires a configured Google OAuth client ID", () => {
  for (const value of ["", "  ", null, undefined]) {
    assert.throws(() => getGoogleClientId(value), /sign-in is not configured/);
  }
});

test("rejects values that are not Google OAuth web client IDs", () => {
  assert.throws(() => getGoogleClientId("client-id"), /looks invalid/);
});

test("trims and returns a Google OAuth web client ID", () => {
  assert.equal(
    getGoogleClientId("  example.apps.googleusercontent.com  "),
    "example.apps.googleusercontent.com"
  );
});
