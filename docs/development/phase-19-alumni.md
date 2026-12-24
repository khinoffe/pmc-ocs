# Phase 19 — Alumni Management and Post-Graduation Records

## Scope
A private alumni registry connected to the Phase 18 graduation and commissioning lifecycle. It is not a public directory and does not collect real-world identity or contact information.

## Delivered in this branch
- Alumni record linked one-to-one to a cadet record.
- Unique alumni number in the form `PMC-OCS-ALUM-{graduation-year}-{random-code}`.
- ACTIVE / INACTIVE status.
- Registrar/staff activation only when the cadet is GRADUATED and has a valid ISSUED graduation record.
- Commissioning rank, unit/division and position copied into the initial profile when a commissioning record exists.
- Authenticated staff directory with search and status filtering, capped at 200 records.
- Staff workspace at `/staff/alumni` for registration and profile maintenance.
- Candidate self-service at `/candidate/alumni`, scoped to the authenticated account.
- Audit events for activation and profile changes.
- No public alumni directory, export, or alumni messaging.

## API
- `GET /api/v1/alumni/me` — authenticated account's own alumni record.
- `GET /api/v1/alumni?q=&status=` — requires `cadets.read`.
- `POST /api/v1/alumni/cadets/:cadetId/activate` — requires `cadets.manage`.
- `PATCH /api/v1/alumni/:id` — requires `cadets.manage`.

## Database
- Migration: `20261221130000_alumni_management`.
- Model: `AlumniRecord`; enum: `AlumniStatus`.
- Unique constraints on cadet and alumni number prevent duplicate registration.

## Safeguards
- A missing, revoked, or otherwise invalid graduation record blocks activation.
- Unique database constraints protect against concurrent duplicate activation.
- Candidate lookup is scoped through the authenticated user's cadet record.
- Staff directory is permission-protected and capped at 200 results.
- No real-world legal name, address, date of birth, phone, or personal contact fields are added.

## Acceptance still required
- CI, Prisma validation and isolated migration test.
- Feature-specific tests for graduation eligibility, revoked graduation rejection, duplicate activation, authorization, candidate isolation, audit events and status changes.
- Browser acceptance on mobile and desktop.
- Staging migration and manual workflow validation.

This branch is based on Phase 18 PR #38. It does not merge or deploy to production.
