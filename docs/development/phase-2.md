# Phase 2 – Authentication and Role-Based Permissions

## Implemented
- [x] Account, role, permission, session, invitation, and audit schema.
- [x] Argon2id password hashing and verification.
- [x] Short-lived signed access tokens and hashed, rotating refresh tokens.
- [x] Browser sessions use HttpOnly, SameSite=Lax cookies; Secure is enabled in production.
- [x] Session restoration and refresh after page reload.
- [x] Logout revokes the active server-side session and clears cookies.
- [x] JWT authentication guard validates the live database session.
- [x] Database-backed permission guard and named permission decorator.
- [x] Idempotent role/permission seed and one-time super-admin bootstrap.
- [x] Staff invitations use random one-time tokens, hashed at rest, with 72-hour expiry.
- [x] Invitation acceptance creates an active staff account and marks the invited email verified.
- [x] Staff invitation role allowlist excludes administrator and superintendent roles.
- [x] Resend email delivery adapter; production refuses invitation creation unless mail credentials are configured.
- [x] Responsive portal sign-in and invitation acceptance screens.
- [x] API-wide throttling plus stricter authentication, invitation, and password-recovery limits.
- [x] Generic forgot-password flow with hashed one-hour reset tokens and session revocation after reset.
- [x] Unit tests for cookie parsing; CI runs the test command.
- [x] Prisma client has an explicit output path inside the API workspace.

## Remaining operational setup / production gates
- [ ] Configure a verified sender domain and RESEND_API_KEY / MAIL_FROM in the deployment secret manager. Never commit credentials.
- [ ] Configure production WEB_ORIGIN, DATABASE_URL, and a randomly generated JWT_ACCESS_SECRET (32+ characters).
- [ ] Add MFA for privileged staff accounts.
- [x] Password reset and staff-account recovery flow; transactional email configuration remains an operational requirement.
- [ ] Move throttling to shared Redis storage before running multiple API replicas.
- [ ] Add broader integration tests for login, refresh-token replay, invitations, and permission denial.
- [x] Add initial PostgreSQL migration and verify migration deployment plus role/permission seed against disposable PostgreSQL in CI.\n- [ ] Apply and review migration against the actual staging database.
- [ ] Verify build, migration, seed, bootstrap, and browser flows in staging before production.

## Important notes
- Development mode may return a one-time invitation preview token when no email provider is configured. Production never returns the raw token and refuses to create an invitation until the Resend configuration exists.
- The platform is for a Roblox roleplay community. Do not collect real-world legal identity or sensitive personal information.
- Record-level authorization remains mandatory inside every business module; role permission checks alone are not sufficient.
