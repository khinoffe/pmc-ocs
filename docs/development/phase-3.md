# Phase 3 – Public Website and Recruitment Intake

## Implemented
- Public homepage with announcements and open recruitment cycles.
- Applicant registration, email verification, and server-assigned candidate role.
- Initial application submission, high-entropy tracking code, candidate self-service, and staff status review.
- Permission-gated staff queue search, status filters, bounded pagination, and review-history API.
- Permission-gated announcement creation and editing.
- Announcement scheduling with start/end visibility windows and public detail lookup by slug.
- Applicant email-verification resend with generic response, token rotation, and one-time hashed tokens.
- Recruitment cycle creation and status management.
- CI validates Prisma, applies migrations and seeds on disposable PostgreSQL, runs tests/typechecks and builds API/web.
- Opt-in black-box integration test covering applicant registration, verification-token rotation and replay protection, login/session cookies, staff queue permission denial, application submission, candidate history, public tracking, duplicate-application prevention, and logout.

## Routes
- GET /api/v1/public/announcements
- GET /api/v1/public/announcements/:slug
- POST /api/v1/public/announcements (announcements.manage)
- PATCH /api/v1/public/announcements/:id (announcements.manage)
- GET /api/v1/public/recruitment-cycles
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

## Integration test execution

Run against a disposable staging environment only. The API must be configured for development-preview email delivery, and a recruitment cycle must already be open. The test creates a synthetic applicant account and one application; remove those records after the run if the environment is shared.

```bash
RUN_RECRUITMENT_INTEGRATION=true API_BASE_URL=http://localhost:4000 pnpm --filter @pmc-ocs/api test:integration
```

The test deliberately skips unless both opt-in variables are supplied and refuses to run when NODE_ENV=production. It expects the registration/resend endpoints to return development-preview verification tokens; do not enable this mode in production.

## Announcement scheduling
A published announcement is visible only when its start time is absent or has passed and its end time is absent or has not passed. Editors can unpublish by setting isPublished=false. A start/end window with end at or before start is rejected. Times are ISO-8601 timestamps; use explicit timezone offsets.

## Verification resend
The endpoint accepts an email address but always returns the same generic success message, whether an unverified account exists or not. Existing unused tokens are invalidated before a fresh 24-hour token is issued. Requests are rate-limited. Production delivery requires Resend configuration.

## Remaining acceptance work
- [ ] Run the automated integration suite against disposable staging with an open test recruitment cycle and preview email delivery.
- [ ] Frontend admin screens for announcement editing/scheduling.
- [ ] Frontend resend-verification action and expired-link recovery UX.
- [ ] Confirm staff UI consumes the queue pagination/filter contract and displays review history.
- [ ] Roblox account ownership verification if required by the community.
- [ ] End-to-end browser acceptance with a test recruitment cycle and configured email sender.

## Privacy
Roblox identity and age fields are roleplay-account information only. Do not collect real-world legal identity, age, address, medical information, or personal phone numbers. Public tracking reveals status and timestamps only; internal reviewer notes remain staff-only.
