# Phase 17 — Conduct Hearings and Due Process

## Scope delivered in this branch
- Persistent hearing schedule records linked to the canonical `DisciplineCase` model.
- Hearing lifecycle: `SCHEDULED`, `COMPLETED`, `ADJOURNED`, `CANCELLED`.
- Staff endpoints to schedule and update hearings.
- Candidate-facing notice view that exposes only hearing schedule, agenda, venue, status, and outcome.
- In-app/email-preference-aware notification dispatch through the existing NotificationsService.
- Audit events and case timeline events for hearing scheduling and updates.
- Hearing authority restricted to the assigned case officer or authorized School Command / ODPA oversight. The subject and reporting party cannot administer hearings.

## API
- `POST /api/v1/discipline/cases/:id/hearings`
- `PATCH /api/v1/discipline/hearings/:hearingId`
- Existing `GET /api/v1/discipline/cases/:id` now includes safe hearing notice fields for the subject.
- Staff route: `/staff/discipline`
- Candidate route: `/candidate/discipline`

## Data and validation
- Migration: `20261221100000_discipline_hearings`.
- Scheduling requires a future timestamp and a non-empty agenda (minimum 10 characters).
- Only a scheduled hearing can be updated.
- Completion requires a substantive outcome (minimum 10 characters).
- Hearing updates are transactional with case timeline and audit records; notification dispatch follows the transaction.
- No automatic sanctions are imposed by a hearing status change.

## Acceptance still required
- CI, Prisma validation, and migration test on a disposable PostgreSQL database.
- Feature-specific tests for assigned officer, superintendent/oversight, subject/reporter denial, lifecycle transitions, and candidate data isolation.
- Browser acceptance of staff scheduling and candidate notice pages.
- Staging migration and notification delivery verification.

No production database or deployment was changed by this branch.
