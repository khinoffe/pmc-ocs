import test from "node:test";
import assert from "node:assert/strict";
import { allowedActions, officesOf } from "../src/handoffs/handoff.rules";

test("a candidate belongs to no office even though they may read their own cases", () => {
  assert.deepEqual(officesOf(new Set(["applications.submit", "discipline.read", "discipline.appeal"])), []);
});

test("only the receiving office can receive and only the sender can cancel", () => {
  const record = { status: "SUBMITTED" as const, fromOffice: "OPAA", toOffice: "OTAA" };
  assert.deepEqual(allowedActions(record, ["OTAA"]), ["receive", "return"]);
  assert.deepEqual(allowedActions(record, ["OPAA"]), ["cancel"]);
  assert.deepEqual(allowedActions(record, ["COMMAND"]), []);
  assert.deepEqual(allowedActions({ ...record, status: "COMPLETED" }, ["OPAA", "OTAA"]), []);
});
