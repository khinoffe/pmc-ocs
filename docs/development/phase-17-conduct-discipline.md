# Phase 17 — Conduct, Disciplinary Due Process, and Hearings

## Existing foundation reused

The repository already contained a disciplinary case workflow, appeal records, candidate self-service records, severity and sanction classifications, case assignment, decision rationale, and audit events. This phase extends that foundation rather than duplicating it.

## Added in Phase 17

- Formal disciplinary hearing records with scheduled date/time, optional venue, agenda, status, outcome, notes, creator, and completion timestamp.
- Hearing lifecycle statuses: SCHEDULED, COMPLETED, ADJOURNED, CANCELLED.
- Staff can schedule hearings for cases under review or in hearing.
- A completed hearing requires a recorded outcome.
- Cadets receive an in-system DISCIPLINE notification when a hearing is scheduled or its status is updated.
- Staff case view displays hearing schedules, agendas, outcomes, and allows authorized hearing updates.
- Candidate conduct record view displays their hearing notices and recorded outcomes.
- Navigation links added to staff academic/attendance workspaces and candidate examination portal.
- Database migration: `20261220190000_discipline_hearings`.

## Authorization and due-process safeguards

- Disciplinary officers may manage a case only after it is assigned to their account.
- OCS Superintendent and Super Administrator retain oversight authority.
- Only the assigned officer or authorized superintendent may move a case through review/decision or schedule/update its hearings.
- Appeals are reviewed only by OCS Superintendent or Super Administrator, separating appeal review from routine case handling.
- Existing candidate ownership enforcement remains in place; candidates can view and appeal only their own decided cases.
- Sanction decisions require written rationale; non-`NO_ACTION` sanctions require details.
- Hearing schedule, outcome, and status changes are audit logged.
- No real-world personal details, fabricated cases, or automatic sanctions are added.

## API additions

- `POST /api/v1/discipline/cases/:id/hearings` — `discipline.manage`; assigned officer or superintendent.
- `PATCH /api/v1/discipline/hearings/:id` — `discipline.manage`; assigned officer or superintendent.
- Candidate `GET /api/v1/discipline/mine` now includes hearing records.

## Validation still required

- Apply the Prisma migration and regenerate Prisma Client in CI/staging.
- Run API typecheck/build, Prisma schema validation, migrations, seed, and web build.
- Test assignment enforcement, superintendent override, appeal reviewer restriction, hearing lifecycle, candidate notifications, and candidate record isolation.
- Inspect staff and candidate interfaces on mobile and desktop with populated test records.
- No merge or production deployment is performed by this phase.

## Dependency

This branch is based on Phase 16 attendance/performance. Merge Phase 16 after its prerequisite Phase 15, then merge Phase 17. All changes remain in PMC OCS; CampusTrack is untouched.
