import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED_PERMISSIONS } from "../src/auth/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../src/auth/guards/jwt-auth.guard";
import { PermissionGuard } from "../src/auth/guards/permission.guard";
import { DegreeProgressionController, CorVerificationController } from "../src/degree/degree-progression.controller";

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
