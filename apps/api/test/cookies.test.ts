import test from "node:test";
import assert from "node:assert/strict";
import { readCookie } from "../src/auth/security/cookies";

test("reads a named cookie without mixing adjacent cookies", () => {
  assert.equal(readCookie("theme=dark; ocs_access=abc123; lang=en", "ocs_access"), "abc123");
});

test("decodes URL-encoded cookie values", () => {
  assert.equal(readCookie("ocs_refresh=abc%2Fdef%3D", "ocs_refresh"), "abc/def=");
});

test("returns undefined when a cookie is missing", () => {
  assert.equal(readCookie("theme=dark", "ocs_access"), undefined);
  assert.equal(readCookie(undefined, "ocs_access"), undefined);
});

test("does not throw for malformed percent encoding", () => {
  assert.equal(readCookie("ocs_access=%E0%A4%A", "ocs_access"), undefined);
});
