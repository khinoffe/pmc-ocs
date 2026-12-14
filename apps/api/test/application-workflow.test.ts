import test from "node:test";
import assert from "node:assert/strict";
import { canTransitionApplicationStatus } from "../src/applications/application-workflow";

test("allows the initial screening transitions", () => {
  assert.equal(canTransitionApplicationStatus("SUBMITTED", "UNDER_REVIEW"), true);
  assert.equal(canTransitionApplicationStatus("SUBMITTED", "FOR_CORRECTION"), true);
});

test("rejects skipped or backward transitions", () => {
  assert.equal(canTransitionApplicationStatus("SUBMITTED", "ACCEPTED"), false);
  assert.equal(canTransitionApplicationStatus("UNDER_REVIEW", "SUBMITTED"), false);
});

test("allows final board decisions from the selection board", () => {
  assert.equal(canTransitionApplicationStatus("FOR_SELECTION_BOARD", "ACCEPTED"), true);
  assert.equal(canTransitionApplicationStatus("FOR_SELECTION_BOARD", "WAITLISTED"), true);
});

test("terminal statuses cannot be advanced", () => {
  assert.equal(canTransitionApplicationStatus("ACCEPTED", "REJECTED"), false);
  assert.equal(canTransitionApplicationStatus("REJECTED", "UNDER_REVIEW"), false);
});
