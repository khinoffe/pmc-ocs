# Phase 3 – Public Website and Recruitment Intake

## Implemented
- Public homepage with published announcements and currently open recruitment cycles.
- Applicant registration using Roblox roleplay identity, email verification, and server-assigned candidate role.
- Verification resend with generic responses, token rotation, one-time hashed tokens, expiry, and rate limits.
- Applicant login/session, candidate self-service application history, and public tracking with status/timestamps only.
- Initial application submission with high-entropy tracking codes and duplicate-active-application prevention.
- Permission-gated staff review queue with search, status filters, bounded pagination, valid status transitions, and review history.
- Permission-gated staff announcement workspace for creating, editing, publishing/unpublishing, and scheduling public notices.
- Permission-gated staff recruitment workspace for creating cycles, opening/closing/archiving cycles, and viewing application counts.
- Announcement schedule validation and public visibility windows.
- CI provisions disposable PostgreSQL, applies migrations, seeds roles/permissions, runs unit tests, starts the API, executes black-box recruitment integration tests, typechecks API, and builds API/web.

## Routes
- GET /api/v1/public/announcements
- GET /api/v1/public/announcements/:slug
- GET /api/v1/public/announcements/manage (announcements.manage)
- POST /api/v1/public/announcements (announcements.manage)
- PATCH /api/v1/public/announcements/:id (announcements.manage)
- GET /api/v1/public/recruitment-cycles
- GET /api/v1/public/recruitment-cycles/manage (recruitment.manage)
- POST /api/v1/public/recruitment-cycles (recruitment.manage)
- PATCH /api/v1/public/recruitment-cycles/:id/status (recruitment.manage)
- POST /api/v1/auth/applicant/register
- POST /api/v1/auth/applicant/verify-email
- POST /api/v1/auth/applicant/resend-verification
- POST /api/v1/applications
- GET /api/v1/applications/mine
- GET /api/v1/applications/track/:trackingCode
- GET /api/v1/applications (applications.read; status, search, page, pageSize)
- GET /api/v1/applications/:id/history (applications.read)
- PATCH /api/v1/applications/:id/status (applications.review)

## Automated integration coverage
The opt-in API integration suite creates a uniquely named recruitment cycle and synthetic applicant in the disposable test database, then checks:
- Applicant registration and development-preview verification delivery.
- Resend invalidates the previous token; the new token verifies once and cannot be replayed.
- Login issues HttpOnly session cookies and the profile endpoint recognizes the applicant.
- Applicants cannot access the staff queue.
- Application submission, public tracking, and candidate history work.
- Duplicate active applications are rejected.
- Logout revokes the session.
- Test-created records are cleaned up after execution.

The CI workflow runs this suite against its own ephemeral PostgreSQL database and local API. It refuses production execution. Local/manual execution requires `RUN_RECRUITMENT_INTEGRATION=true`, `API_BASE_URL`, and `DATABASE_URL`, with the API running in development-preview email mode. Never enable development-preview token exposure in production.

## Remaining operational acceptance
- [ ] Run browser acceptance against the actual staging deployment.
- [ ] Verify Resend sender/domain configuration and real email delivery in staging.
- [ ] Confirm the deployment environment has the required secrets and database migration state.
- [ ] Decide whether Roblox account ownership verification is required by the community.

These operational checks require a configured staging environment and are separate from the Phase 3 code/CI implementation. No production deployment is part of Phase 3.

## Branding intentionally deferred
Logos, seals, banners, photography, and final color/theme decisions are intentionally deferred until the owner supplies assets and approves a visual direction. The current palette and imagery are provisional.

## Privacy
Roblox identity and age fields are roleplay-account information only. Do not collect real-world legal identity, age, address, medical information, or personal phone numbers. Public tracking reveals status and timestamps only; internal reviewer notes remain staff-only.
