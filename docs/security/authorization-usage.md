# Authorization Usage

Protect private routes with both authentication and permission guards:

```ts
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("applications.review")
@Post("applications/:id/review")
reviewApplication() {
  // The business service must still verify that this record is in
  // the current officer's permitted scope.
}
```

Authentication proves the caller has an active session. Permission checks prove the caller has the named capability. Neither replaces record-level authorization.

## Record-level authorization examples
- Candidate: query records by the authenticated candidate's user ID.
- Instructor: query only sessions and candidates assigned to that instructor.
- Evaluator: query only interviews or evaluations assigned to that evaluator.
- Disciplinary officer: query only cases assigned to that officer.
- Registrar: access registration records within the registrar's assigned scope.

Do not trust a user ID, office ID, candidate ID, or assignment ID supplied by the browser without checking it against the authenticated actor's permissions and relationships.

## Current implementation
- JWT bearer access tokens are short-lived.
- Every protected request checks that the referenced session is still active.
- Refresh tokens are rotated and only their SHA-256 hashes are stored.
- PermissionGuard loads current role permissions from the database.
- Role/permission seeding is idempotent.

Production hardening still required: MFA for privileged accounts, email verification, password reset, invitation delivery, login throttling, security monitoring, and external Roblox identity verification.
