import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED_PERMISSIONS } from "../src/auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../src/auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../src/auth/guards/permission.guard";
import { DegreeProgressionController, CorVerificationController } from "../src/degree/degree-progression.controller";
import { AlumniController } from "../src/alumni/alumni.controller";
import { DisciplineController } from "../src/discipline/discipline.controller";

const prototype = DegreeProgressionController.prototype;
const required = (method: string): string[] | undefined =>
  Reflect.getMetadata(REQUIRED_PERMISSIONS, prototype[method as keyof typeof prototype]);

test("degree progression controller requires authentication and permission evaluation globally", () => {
  const guards = Reflect.getMetadata("__guards__", DegreeProgressionController) ?? [];
  assert.ok(guards.includes(JwtAuthGuard));
  assert.ok(guards.includes(PermissionGuard));
});

test("registrar requirement and application review routes require registration.manage", () => {
  assert.deepEqual(required("createRequirement"), ["registration.manage"]);
  assert.deepEqual(required("queue"), ["registration.manage"]);
  assert.deepEqual(required("review"), ["registration.manage"]);
  assert.deepEqual(required("decide"), ["registration.manage"]);
});

test("enrollment completion, registrar transcript and COR issuance use distinct permissions", () => {
  assert.deepEqual(required("complete"), ["training.manage"]);
  assert.deepEqual(required("registrarTranscript"), ["grades.read"]);
  assert.deepEqual(required("issueCor"), ["cor.manage"]);
  assert.deepEqual(required("downloadRegistrarRequirementDocument"), ["registration.manage"]);
});

test("candidate self-service routes rely on authenticated identity, not registrar permissions", () => {
  for (const method of ["catalog", "enrollments", "mine", "create", "upload", "submit", "transcript", "downloadCor"]) {
    assert.equal(required(method), undefined, method + " should not require a staff-only permission");
  }
});

test("public COR verification endpoint does not inherit authenticated staff controller guards", () => {
  assert.equal(Reflect.getMetadata("__guards__", CorVerificationController), undefined);
});


test("alumni self-service and staff-management routes have separate authorization boundaries", () => {
  const guards = Reflect.getMetadata("__guards__", AlumniController) ?? [];
  assert.ok(guards.includes(JwtAuthGuard));
  assert.ok(guards.includes(PermissionGuard));
  const alumni = AlumniController.prototype;
  const permission = (method: string) => Reflect.getMetadata(REQUIRED_PERMISSIONS, alumni[method as keyof typeof alumni]);
  assert.equal(permission("mine"), undefined);
  assert.deepEqual(permission("list"), ["cadets.read"]);
  assert.deepEqual(permission("activate"), ["cadets.manage"]);
  assert.deepEqual(permission("update"), ["cadets.manage"]);
});

test("discipline endpoints separate read, investigation, decision, appeal, and closure permissions", () => {
  const guards = Reflect.getMetadata("__guards__", DisciplineController) ?? [];
  assert.ok(guards.includes(JwtAuthGuard));
  assert.ok(guards.includes(PermissionGuard));
  const discipline = DisciplineController.prototype;
  const permission = (method: string) => Reflect.getMetadata(REQUIRED_PERMISSIONS, discipline[method as keyof typeof discipline]);
  assert.deepEqual(permission("list"), ["discipline.read"]);
  assert.deepEqual(permission("report"), ["discipline.report"]);
  assert.deepEqual(permission("assign"), ["discipline.assign"]);
  assert.deepEqual(permission("investigation"), ["discipline.investigate"]);
  assert.deepEqual(permission("uploadEvidence"), ["discipline.investigate"]);
  assert.deepEqual(permission("downloadEvidence"), ["discipline.read"]);
  assert.deepEqual(permission("scheduleHearing"), ["discipline.investigate"]);
  assert.deepEqual(permission("updateHearing"), ["discipline.investigate"]);
  assert.equal(permission("decide"), undefined, "service-level authority checks distinguish ODPA and command decision powers");
  assert.equal(permission("dismiss"), undefined, "service-level authority checks distinguish ODPA and command dismissal powers");
  assert.deepEqual(permission("appeal"), ["discipline.appeal"]);
  assert.deepEqual(permission("reviewAppeal"), ["discipline.appeal.review"]);
  assert.deepEqual(permission("close"), ["discipline.close"]);
});
