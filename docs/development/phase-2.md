# Phase 2 – Authentication and Role-Based Permissions

## Objective
Establish secure account identity, session handling, role assignment, and server-side authorization primitives for the OCS platform.

## Security principles
- Roblox User ID is the stable community identity; Roblox username is a mutable display field.
- Email is a contact/login attribute and must be verified before sensitive account recovery or notification workflows.
- Never store plaintext passwords, raw refresh tokens, or secrets.
- Use Argon2id for password hashing and hash refresh tokens before database persistence.
- Enforce permissions in the API. Hiding a button in the frontend is not authorization.
- Apply record-level scope checks in each business module; a role alone does not grant unrestricted access to every record.
- Privileged roles should require MFA before production access.
- Public self-registration must not grant staff roles. Staff accounts are provisioned through an authorized invitation workflow.
- Log security-sensitive events without logging passwords, tokens, or unnecessary personal data.

## Role catalog
SUPER_ADMIN, SYSTEM_ADMIN, OCS_SUPERINTENDENT, RECRUITMENT_OFFICER, ADMISSION_OFFICER, EVALUATOR, REGISTRAR, TRAINING_OFFICER, INSTRUCTOR, ACADEMIC_OFFICER, DISCIPLINARY_OFFICER, OFFICER_CANDIDATE.

## Implementation progress
- [x] Account, role, permission, session, invitation, and audit schema.
- [x] Argon2id password verification.
- [x] Short-lived signed access token issuance.
- [x] Refresh-token hashing and rotation.
- [x] Login, logout, refresh, and current-user endpoints.
- [x] JWT authentication guard with active-session validation.
- [x] Permission decorator and database-backed permission guard.
- [x] Idempotent initial role and permission seed script.
- [x] Security and authorization documentation.
- [ ] Staff invitation creation and acceptance workflow.
- [ ] Email verification and password reset.
- [ ] MFA for privileged roles.
- [x] API-wide throttling and stricter login/refresh rate limits.\n- [ ] Distributed rate-limit storage and security monitoring.
- [ ] Automated authentication and authorization tests.
- [ ] Install dependencies, generate Prisma client, validate schema, migrate, seed, and run application builds.

## Acceptance criteria
1. Passwords are stored only as Argon2id hashes.
2. Refresh tokens are stored only as hashes and rotate on use.
3. Invalid, expired, revoked, and replayed refresh tokens are rejected.
4. API endpoints can require named permissions.
5. Staff roles cannot be assigned by public registration.
6. Access is denied by default when role or permission checks fail.
7. Authentication events are auditable without exposing credentials.
8. Automated tests cover success and failure paths.
9. Record-level authorization is enforced by each business module before release.
