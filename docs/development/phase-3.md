# Phase 3 – Public Website and Recruitment Intake

## Implemented in this branch
- [x] Public homepage shows published announcements and currently open recruitment cycles.
- [x] Public announcement detail lookup by published slug.
- [x] Announcement editing, publication controls, and scheduled start/end windows are permission-gated and audited.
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
- [x] Staff application queue API supports status filtering, text search, bounded pagination, and total-page metadata.
- [x] Staff can retrieve application review history, including reviewer and internal notes, with applications.read permission.

## API routes
### Public
- GET /api/v1/public/announcements
- GET /api/v1/public/announcements/:slug (published, currently visible announcements only)
- PATCH /api/v1/public/announcements/:id (announcements.manage; editable fields: title, excerpt, content, isPublished, startsAt, endsAt)
- GET /api/v1/public/recruitment-cycles

### Applicant account
- POST /api/v1/auth/applicant/register
- POST /api/v1/auth/applicant/verify-email

### Applications
- POST /api/v1/applications
- GET /api/v1/applications/mine
- GET /api/v1/applications/track/:trackingCode
- GET /api/v1/applications (applications.read; query: status, search, page, pageSize)
- GET /api/v1/applications/:id/history (applications.read)
- PATCH /api/v1/applications/:id/status (applications.review)

### Recruitment content management
- POST /api/v1/public/announcements (announcements.manage)
- POST /api/v1/public/recruitment-cycles (recruitment.manage)
- PATCH /api/v1/public/recruitment-cycles/:id/status (recruitment.manage)

## Remaining before Phase 3 acceptance
- [x] CI: Prisma generation/validation, disposable PostgreSQL migrations, role/permission seeding, unit tests, typechecks, and both application builds.
- [x] Apply both Prisma migrations and seed roles/permissions against disposable PostgreSQL in CI.
- [x] Add bounded staff queue filters and pagination at the API layer.
- [x] Add permission-gated application review history endpoint.
- [ ] Add automated integration tests for applicant registration, verification, submission, tracking, and review permissions.
- [x] Add announcement editing, scheduling controls, and public announcement detail API.
- [x] Add applicant email resend and expired-verification recovery endpoint. The endpoint invalidates earlier unused tokens and sends a new 24-hour token.
- [ ] Verify Roblox identity ownership if stronger account proof is required.
- [ ] Perform end-to-end browser acceptance testing with a test recruitment cycle.
- [ ] Confirm staff UI consumes the new pagination/filter contract and displays review history.

## Queue API contract
GET /api/v1/applications?status=UNDER_REVIEW&search=alpha&page=1&pageSize=20

Returns an object with data and pagination fields: page, pageSize, total, totalPages, hasNextPage, and hasPreviousPage. pageSize is capped at 50. Search matches tracking code, roleplay rank/unit, candidate display name, Roblox username, and Roblox User ID.

## Data protection
- Roblox identity fields refer to the roleplay account, not legal identity.
- The age field is the roleplay character's declared age, not real-world age.
- Tracking lookup returns only tracking code, status, and timestamps.
- Candidate records are restricted by authenticated identity; staff access is permission-checked.
- Review history contains internal staff notes and is not exposed through public tracking or candidate self-service endpoints.
