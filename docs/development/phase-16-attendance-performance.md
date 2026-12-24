# Phase 16 — Attendance, Formation, and Cadet Performance

## Delivered in this increment

- Attendance sessions for academic classes, formations, parades, physical training, and other academy activities.
- Session creation with date/time, optional location/notes, and an attendance roll call for selected Officer Candidates.
- Attendance statuses: PRESENT, ABSENT, LATE, and EXCUSED.
- Registrar/training staff session register with present/absent/late/excused totals.
- Session detail view with correction of individual attendance entries; corrections are audit logged.
- Candidate self-service attendance history and summary totals.
- Cadet performance observations with category, 1–5 rating, descriptive notes, recorder, and timestamp.
- Performance categories are configurable text values in the API; the initial workspace offers Formation, Leadership, Discipline, Teamwork, Physical Fitness, Academic, and General.
- All attendance and performance writes create audit events.
- Uses existing Roblox username and Cadet ID identity fields; no real-world personal details are added.

## API

- `POST /api/v1/attendance/sessions` — `attendance.manage`; creates session and attendance entries atomically.
- `GET /api/v1/attendance/sessions` — `attendance.read`; returns recent sessions and status totals.
- `GET /api/v1/attendance/sessions/:id` — `attendance.read`; returns roll call details.
- `PATCH /api/v1/attendance/entries/:id` — `attendance.manage`; corrects a status/remark and records an audit event.
- `GET /api/v1/attendance/me` — authenticated Officer Candidate; own attendance history only.
- `POST /api/v1/attendance/performance` — `attendance.manage`; records a performance observation for a registered Officer Candidate.
- `GET /api/v1/attendance/candidates/:candidateId/performance` — `attendance.read`; staff performance history.
- Existing `attendance.read` and `attendance.manage` permissions are reused. Training Officer, Instructor, and OCS Superintendent roles already have attendance management access; Registrar has read access.

## Data safeguards

- Attendance sessions reject duplicate cadet entries and validate that each selected account has the Officer Candidate role.
- Session creation is transactional: session and all attendance entries are written together.
- Attendance status is constrained to the four supported values.
- Performance ratings are constrained to 1–5 and notes are required.
- Attendance corrections and performance records are audit logged.
- Candidate self-service endpoint verifies the Officer Candidate role and only returns the authenticated candidate's own entries.
- No attendance or performance records are fabricated.

## Validation still required

- Apply the new Prisma migration to a test/staging database and regenerate Prisma client.
- Run API typecheck, schema validation, migrations, seed, API tests, integration tests, and web build.
- Test access as Instructor, Training Officer, Registrar, Officer Candidate, and unauthorized staff.
- Verify roll-call counts, duplicate handling, correction audit events, and candidate self-service isolation with populated staging data.
- Confirm the staff attendance page and candidate attendance page render correctly on desktop and mobile.
- No production deployment or merge is performed by this phase.

## Dependency

Phase 16 is based on the Phase 15 academic-records branch. Merge Phase 15 before Phase 16.
