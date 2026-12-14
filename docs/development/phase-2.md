# Phase 2 – Authentication and Role-Based Permissions

## Implemented in this branch
- [x] Account, role, permission, session, invitation, and audit schema.
- [x] Argon2id password verification.
- [x] Short-lived signed access token issuance.
- [x] Refresh-token hashing and rotation in the API.
- [x] Login, logout, refresh, and current-user endpoints.
- [x] JWT authentication guard with active-session validation.
- [x] Permission decorator and database-backed permission guard.
- [x] Idempotent initial role and permission seed script.
- [x] One-time bootstrap script for the first administrator.
- [x] Expiring, single-use staff invitation creation and acceptance endpoints.
- [x] Staff invitation acceptance screen.
- [x] Responsive portal login and public landing screen.
- [x] API-wide throttling with stricter login/refresh/invitation limits.
- [x] Authentication and authorization documentation.

## Remaining before production
- [ ] Connect a transactional email provider and deliver invitation links directly to invited email addresses.
- [ ] Add email verification and password recovery workflows.
- [ ] Add MFA for privileged accounts.
- [ ] Use a shared Redis-backed rate-limit store in multi-instance deployments.
- [ ] Add automated unit and integration tests for login, refresh rotation, invitation replay, and permission denial.
- [ ] Add record-level authorization to each business module as it is built.
- [ ] Implement secure browser token handling (prefer HttpOnly, Secure, SameSite cookies or a backend-for-frontend pattern); do not persist refresh tokens in localStorage.
- [ ] Run dependency installation, Prisma generation/validation/migration, seed, API build, web build, and end-to-end verification.

## Important implementation notes
- The invitation endpoint currently returns a one-time raw invitation token to an authorized administrator because email delivery is not configured. Treat this as development-only, not production delivery.
- The current login UI keeps the access token only in component memory and does not persist the refresh token. It is a development integration, not the finished production session architecture.
- Public self-registration is not implemented. Staff accounts are provisioned through authorized invitations; candidate registration will be developed in the recruitment phase.
- This is a Roblox roleplay community platform. Do not collect real-world legal identity or sensitive personal information.

## Acceptance criteria
1. Passwords are stored only as Argon2id hashes.
2. Refresh tokens are stored only as hashes and rotate on use.
3. Invalid, expired, revoked, and replayed refresh tokens are rejected.
4. API endpoints can require named permissions.
5. Staff roles cannot be assigned by public registration.
6. Access is denied when role or permission checks fail.
7. Authentication events are auditable without exposing credentials.
8. Automated tests cover success and failure paths.
9. Record-level authorization is enforced by each business module before release.
