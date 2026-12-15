import test from "node:test";
import assert from "node:assert/strict";
import {
  APPLICATION_STATUS_TRANSITIONS,
  canTransitionApplicationStatus,
} from "../src/applications/application-workflow";

test("allows every explicitly configured application status transition", () => {
  for (const [from, destinations] of Object.entries(APPLICATION_STATUS_TRANSITIONS)) {
    for (const to of destinations) {
      assert.equal(canTransitionApplicationStatus(from, to), true, `${from} -> ${to}`);
    }
  }
});

test("rejects transitions that are not explicitly configured", () => {
  assert.equal(canTransitionApplicationStatus("SUBMITTED", "ACCEPTED"), false);
  assert.equal(canTransitionApplicationStatus("ACCEPTED", "SUBMITTED"), false);
  assert.equal(canTransitionApplicationStatus("REJECTED", "UNDER_REVIEW"), false);
  assert.equal(canTransitionApplicationStatus("FAILED", "PASSED"), false);
});

test("rejects unknown and same-status transitions", () => {
  assert.equal(canTransitionApplicationStatus("UNKNOWN", "SUBMITTED"), false);
  assert.equal(canTransitionApplicationStatus("SUBMITTED", "SUBMITTED"), false);
  assert.equal(canTransitionApplicationStatus("ACCEPTED", "ACCEPTED"), false);
});
