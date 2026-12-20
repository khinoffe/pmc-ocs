import test from "node:test";
import assert from "node:assert/strict";
import { assertDecisionSanction, canTransitionCase } from "../src/discipline/discipline-workflow";
test("case workflow transitions are controlled",()=>{assert.equal(canTransitionCase("REPORTED","UNDER_REVIEW"),true);assert.equal(canTransitionCase("UNDER_REVIEW","HEARING"),true);assert.equal(canTransitionCase("HEARING","DECIDED"),true);assert.equal(canTransitionCase("CLOSED","UNDER_REVIEW"),false);});
test("decided cases can be appealed or closed",()=>{assert.equal(canTransitionCase("DECIDED","APPEALED"),true);assert.equal(canTransitionCase("DECIDED","CLOSED"),true);assert.equal(canTransitionCase("APPEALED","DECIDED"),true);});
test("sanctions require written reasons",()=>{assert.throws(()=>assertDecisionSanction("SUSPENSION",""),/written explanation/);assert.doesNotThrow(()=>assertDecisionSanction("WARNING","Formal warning."));assert.doesNotThrow(()=>assertDecisionSanction("NO_ACTION"));});
