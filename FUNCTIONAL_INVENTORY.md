# Functional inventory

Status key: **C** = connected to an API, not yet verified by signing in and using it. **S** = static content. API calls are read from each page's source and may be incomplete where the path is built indirectly.

No page is marked "fully verified": that needs a signed-in browser pass with each role.

## Public/Account

| Page | API paths used | Status |
|---|---|---|
| `/about` | — | S |
| `/academy` | — | S |
| `/announcements` | `/public/announcements` | C |
| `/apply` | — | C |
| `/contact` | — | S |
| `/forgot-password` | — | C |
| `/invite/accept` | — | C |
| `/login` | `/auth/login`, `/auth/logout`, `/auth/me`, `/auth/refresh` | C |
| `/notifications` | `/notifications`, `/notifications/preferences`, `/notifications/read-all`, `/notifications/unread-count` | C |
| `/organization/[slug]` | — | S |
| `/organization` | — | S |
| `/` | — | C |
| `/recruitment` | — | S |
| `/register` | — | C |
| `/reset-password` | — | C |
| `/track` | — | C |
| `/verify-email` | — | C |
| `/verify` | `/degree/cor/verify/:id` | C |

## Cadet/Applicant

| Page | API paths used | Status |
|---|---|---|
| `/candidate/alumni` | `/alumni/me` | C |
| `/candidate/attendance` | `/attendance/me` | C |
| `/candidate/cor` | `/degree/enrollments/mine` | C |
| `/candidate/degree-applications` | `/auth/me`, `/degree/applications`, `/degree/applications/:id/documents`, `/degree/applications/:id/submit`, `/degree/applications/documents/:id/download`, `/degree/applications/mine`, `/degree/catalog` | C |
| `/candidate/discipline` | `/discipline/cases`, `/discipline/cases/:id/appeals` | C |
| `/candidate/exams` | `/screening/attempts/:id/answers`, `/screening/attempts/:id/submit`, `/screening/candidate/exams`, `/screening/candidate/results`, `/screening/exams/:id/applications/:id/start` | C |
| `/candidate/graduation` | `/graduation/me` | C |
| `/candidate` | `/applications/mine`, `/applications/mine/:code`, `/auth/me`, `/auth/refresh`, `/degree/applications/mine` | C |
| `/candidate/transcript` | `/auth/me`, `/degree/enrollments/:id/transcript`, `/degree/enrollments/mine` | C |

## Staff

| Page | API paths used | Status |
|---|---|---|
| `/staff/academics` | `/academics/phases/:id/subjects`, `/academics/programs`, `/academics/programs/:id/phases` | C |
| `/staff/alumni` | `/alumni`, `/alumni/cadets`, `/graduation/cadets` | C |
| `/staff/announcements` | — | C |
| `/staff/applications` | — | C |
| `/staff/attendance` | `/attendance/candidates`, `/attendance/entries`, `/attendance/performance`, `/attendance/roster`, `/attendance/sessions`, `/attendance/sessions/:id/:id` | C |
| `/staff/cor` | `/degree/registrar/cor` | C |
| `/staff/degree-applications` | — | C |
| `/staff/degree-transcripts` | `/auth/me`, `/degree/registrar/enrollments`, `/degree/registrar/enrollments/:id/transcript` | C |
| `/staff/departments` | `/organization/units` | C |
| `/staff/discipline` | `/discipline/accounts`, `/discipline/investigators`, `/discipline/cases`, `/discipline/cases/:id/send-for-decision`, `/discipline/hearings` | C |
| `/staff/email` | `/auth/staff-invitations`, `/auth/staff-invitations/:id/:id`, `/email/history` | C |
| `/staff/graduation` | `/graduation/cadets` | C |
| `/staff/logistics` | `/logistics/items`, `/logistics/items/:id/movements` | C |
| `/staff` | — | S |
| `/staff/personnel` | `/organization/positions`, `/organization/ranks`, `/organization/units`, `/personnel`, `/personnel${term.trim() `, `/personnel/:id`, `/personnel/accounts`, `/personnel/:id/history`, `/personnel/me` | C |
| `/staff/recruitment` | — | C |
| `/staff/screening` | `/applications`, `/public/recruitment-cycles`, `/screening/applications/:id/scores`, `/screening/cycles/:id/criteria`, `/screening/cycles/:id/exams`, `/screening/decisions`, `/screening/exams`, `/screening/exams/:id/publish`, `/screening/exams/:id/release`, `/screening/exams/:id/questions`, `/screening/interviews`, `/screening/interviews/:id/evaluation` | C |
| `/staff/grading` | `/academics/programs`, `/academics/phases/:id/subjects`, `/academics/subjects/:id/assessments`, `/academics/assessments/:id/roster`, `/academics/assessments/:id/grades` | C |
| `/staff/cadets` | `/applications`, `/cadets`, `/cadets/batches`, `/cadets/enroll`, `/cadets/:id/status` | C |
| `/staff/search` | `/search` | C |

## Gaps against the master specification

| Item | State |
|---|---|
| High Command dashboard | Counts-only overview at `/staff/command`. No exportable reports. Not verified in a browser. |
| Position classification (Administrator / Manager / Employee), official titles | Not implemented as fields. Roles are function-based. |
| Disciplinary records restricted to assigned cases | Enforced by assignment and case stage (unit and integration tests). |
| Interoffice handoff records | Implemented at `/staff/handoffs`, sent manually. Integration tested; not verified in a browser. |
| Application drafts | Not verified. |
| Staff application and approval before invitation | Not implemented. Administrators invite directly. |
| Reported "BMS application not visible" issue | Degree applications are listed under Degree admissions (staff) and My Applications (candidate). Not re-verified in a browser. |
| Curriculum: 8 subjects in every one of 8 phases (4 minor, 4 major) | **Conflicts with the current catalog**, which holds 72 entries (8 per catalog). The subjects for each phase are needed; none are invented. |
