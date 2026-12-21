# Phase 18 — Cadet Completion, Graduation, and Commissioning

## Implemented in this branch
- Five explicit completion clearance areas: Academic, Attendance, Discipline, Logistics, Administrative.
- Each clearance records CLEARED / NOT_CLEARED, notes, reviewer, and timestamp.
- Graduation issuance is blocked unless all five areas are explicitly CLEARED.
- Graduation record snapshots cadet number, course, program, batch, date, and optional approved distinction.
- Graduation record creation and cadet status transition to GRADUATED occur in one database transaction.
- Commissioning is a separate workflow requiring a valid issued graduation record.
- Commissioning records capture academy rank, unit/division, position, date, approver, and unique number.
- Candidate self-service page at `/candidate/graduation`.
- Staff workspace at `/staff/graduation`, linked from academic management.
- Notifications use the existing NotificationsService and the existing ACADEMIC_ANNOUNCEMENT notification type.
- Audit events are written for clearance, graduation, and commissioning actions.

## API
- `GET /api/v1/graduation/me`
- `GET /api/v1/graduation/cadets?q=` — requires `cadets.read`
- `POST /api/v1/graduation/cadets/:cadetId/clearances` — requires `cadets.manage`
- `POST /api/v1/graduation/cadets/:cadetId/graduate` — requires `cadets.manage`
- `POST /api/v1/graduation/cadets/:cadetId/commission` — requires `cadets.manage`

## Database
- Migration: `20261221120000_graduation_commissioning`.
- Models: `CompletionClearance`, `GraduationRecord`, `CommissioningRecord`.

## Safeguards
- Only active cadets can receive clearances or graduate.
- Missing or NOT_CLEARED areas block graduation.
- Duplicate graduation and commissioning records are blocked.
- Commissioning requires an issued graduation record.
- No academic pass mark, attendance threshold, honors, or rank hierarchy is invented by this workflow.
- No real-world personal information is introduced.
- Candidate access is tied to the authenticated user's cadet record.

## Acceptance still required
- CI and Prisma schema validation.
- Migration test on a disposable PostgreSQL database.
- Feature-specific tests for clearance enforcement, transaction atomicity, duplicate prevention, authorization, candidate isolation, notifications, and audit.
- Browser acceptance on mobile and desktop.
- Staging validation before any deployment.

This branch is based on Phase 17 PR #37. It does not merge or deploy to production.
