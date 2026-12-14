# Phase 3 – Public Website and Recruitment Intake

## Implemented in this branch
- [x] Public homepage shows published announcements and currently open recruitment cycles.
- [x] Applicant account registration using email and Roblox account identifiers.
- [x] Roblox User ID and username input validation.
- [x] Applicant email verification with a one-time hashed 24-hour token.
- [x] Candidate role assignment is performed server-side; no public role selection.
- [x] Initial application submission is restricted to the authenticated Officer Candidate role.
- [x] Application fields: roleplay-character age, current roleplay rank, unit/division, current position, course, and program.
- [x] Unique, high-entropy OCS tracking code generated on submission.
- [x] Candidate application history and public tracking lookup expose only status and timestamps.
- [x] Recruitment staff queue with applicant roleplay profile and controlled status transitions.
- [x] Status changes require applications.review permission and are stored in ApplicationReview and AuditEvent.
- [x] Public announcement creation and recruitment-cycle management are permission-gated.
- [x] Only one open recruitment cycle is maintained through the management endpoint.
- [x] Phase 3 database migration for announcements, cycles, applications, reviews, and email verification.
- [x] Applicant registration, verification, application, tracking, and staff review screens.
- [x] Responsive public homepage and staff review layout.

## API routes
### Public
- GET /api/v1/public/announcements
- GET /api/v1/public/recruitment-cycles

### Applicant account
- POST /api/v1/auth/applicant/register
- POST /api/v1/auth/applicant/verify-email

### Applications
- POST /api/v1/applications
- GET /api/v1/applications/mine
- GET /api/v1/applications/track/:trackingCode
- GET /api/v1/applications (applications.read)
- PATCH /api/v1/applications/:id/status (applications.review)

### Recruitment content management
- POST /api/v1/public/announcements (announcements.manage)
- POST /api/v1/public/recruitment-cycles (recruitment.manage)
- PATCH /api/v1/public/recruitment-cycles/:id/status (recruitment.manage)

## Remaining before Phase 3 acceptance
- [x] Run and pass CI: Prisma generation/validation, disposable PostgreSQL migrations, role/permission seeding, unit tests, typechecks, and both application builds.
- [x] Apply both Prisma migrations and seed roles/permissions against disposable PostgreSQL in CI.\n- [ ] Repeat migration and seed verification against the actual staging database.
- [ ] Add automated integration tests for applicant registration, verification, submission, tracking, and review permissions.
- [ ] Add staff queue filters, pagination, and detailed application history.
- [ ] Add announcement editing, scheduling controls, and public announcement detail pages.
- [ ] Add applicant email resend and expired-verification recovery.
- [ ] Verify Roblox identity ownership if the community requires stronger account proof.
- [ ] Perform end-to-end browser acceptance testing with a test recruitment cycle.

## Data protection
- Roblox identity fields refer to the roleplay account, not legal identity.
- The age field is the roleplay character's declared age, not real-world age.
- Tracking lookup returns only tracking code, status, and timestamps.
- Candidate records are restricted by authenticated identity; staff access is permission-checked.
