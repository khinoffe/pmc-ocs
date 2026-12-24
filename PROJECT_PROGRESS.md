# Project progress

**Objective:** a complete, reliable PMC OCS management system (fictional Roblox roleplay), improved in place. Full specification: the owner's "Master Development Prompt".

**Stage:** staging. Production has not been changed.

## Completed (merged to `staging/phase-20-neon`, deployed to staging)
- Role-based portal access; graduate-only pages; screening page size fix.
- Office portals OPAA, OTAA, ODPA.
- Curriculum assignment screen, session countdown and locking, invitation resend/revoke, record search, email history (migration `20261223120000_sessions_invitations_email`, applied to the staging database).

## Navigation and dashboard foundations (merged and deployed to staging, 2026-12-24)
- Cause of the moving sidebar: every page rendered its own copy and links reloaded the document.
- One persistent portal menu with collapsible rail, mobile drawer and bottom bar.
- Still to verify: signed in on staging, candidate menu, real phones.

## Applicant lifecycle, part 1 (PR 49, deployed to staging, 2026-12-24)
- Finding: the reported "missing BMS application" symptoms have two causes in the code. A new application is a draft that staff cannot see until submitted, and decided applications left the staff list. The one application on staging is BML, approved.
- Added a Decided view, next-step text for applicants, a load-error message, and an end-to-end test (draft to approval).
- Files: degree service and controller, degree pages, `lib/next-step.ts`, `degree.integration.test.ts`, CI workflow. No schema change.

## Applicant lifecycle and examinations (2026-12-24)
- Applicants now see their own OCS application, status and next step on the candidate dashboard. Before, no page read `/applications/mine`.
- An exam attempt survives a reload: answers are saved as chosen, the same attempt resumes with the original deadline, and the countdown uses server time. No schema change.
- Staff queue checked: it already lists every status, so decided applications stay findable.
- Applicants can now correct and resubmit a returned application on the Apply page. They see the note attached to the return (no other staff notes).
- Owner decisions (2026-12-24), done: each exam either shows results immediately or holds them until staff release them; a timed-out attempt is graded from its saved answers (on submit, or the next time the exam is looked up). Migration `20261224090000_exam_result_release` (one column, applied to staging only).

## Academic records, part 1 (2026-12-24)
- Finding: the assessment and grading API had no staff screen. Added `/staff/grading` (OTAA, `grades.manage`).
- A grade is now refused unless the candidate has an active enrollment in the subject's program. The audit entry keeps the previous score.
- Open gaps: any account with `grades.manage` can grade any subject (no per-instructor scope); grades are visible to the candidate as soon as saved.
- Added `/staff/cadets` (batches, enrol accepted applicants, status); before, these had no screen. Graduated status can no longer be set or changed by hand.

## Personnel identity (2026-12-24)
- Fixed: registering staff needed an internal account ID no screen showed (now an account search); rank, position and office are editable; changes are audited and shown as assignment history; the staff dashboard shows the person's rank and title.
- Positions now follow the specification (22) with official title, classification and office. Old faculty positions are retired, not deleted. A position cannot be paired with another office.
- Classification is recorded only; it grants no permissions. Mapping it to Administrator / Manager / Employee access is not done.
- Migration `20261224100000_position_identity` (applied to staging only).

## Discipline (ODPA) access (2026-12-24)
- Fixed: every disciplinary officer could read every active case and its evidence; a subject holding oversight or command permission could read the internal file about themselves. Command-only accounts could manage hearings on minor cases.
- Access now follows assignment and stage: the investigator; officers for unassigned triage; a separate decider once the case is sent for decision (new step); closers and appeal reviewers at their stage.
- Account and investigator pickers replace pasted IDs; only usable actions are shown; candidates can appeal a decision; new reports notify disciplinary officers.
- Limit: once assigned, only an oversight account (currently Super Administrator) can reassign a minor or moderate case.

## Interoffice handoffs (Batch 10, 2026-12-24)
- New screen `/staff/handoffs`: unique reference, sending and receiving office, owner, status, next action, linked record and history.
- One open handoff per receiving office and record, enforced by the database.
- Applications reach OTAA only from the examination stage. Only ODPA can refer a disciplinary case, and only one the sender may open; the receiver sees the case number and the sender's note.
- High Command sees every handoff; offices see what they sent or received.
- Migration `20261224140000_office_handoffs` (applied to staging only).
- Limit: handoffs are sent by a person; no workflow creates one automatically.

## High Command overview (Batch 11, 2026-12-24)
- New screen `/staff/command`: counts of applications, cadets, personnel, discipline cases and open handoffs; major cases awaiting command decision; audit action totals for accounts with audit access.
- Counts only, no names or case details. Restricted to accounts with command review authority.
- Not done: printable or exportable reports; per-office performance measures (none are defined).

## Shared services and search (Batches 12–13, 2026-12-24)
- Checked by reading the code: a failed notification email is recorded and does not fail the action that raised it. Inbox placement was not tested.
- Search: cadet results now open the cadet registry; personnel can be found by official title; permission limits have an integration test.
- Not done: search does not cover handoffs or disciplinary cases.

## Interface (Batch 14, 2026-12-24)
- Summary cards from live API data: candidate dashboard (enrollment, open examinations, results, notifications) and staff dashboard (handoffs waiting, command decisions, notifications), each shown only where the account has access, with loading and error states.
- Command overview panels sit in two columns, one on phones.
- Card layout rendered at 360, 768 and 1280 px from the real stylesheet with sample markup. The signed-in pages were not checked in a browser.
- The sidebar, mobile bar and drawer already share one navigation definition; they were not changed.
- The design reference site (settigation.com) could not be fetched.
- Completed in continuation pass (see below): attendance, grades summary, and upcoming-session cards.

## Signed-in browser checks (Batch 15, 2026-12-24)
- CI now signs in through the real web app as candidate, super administrator, recruitment officer, instructor and disciplinary officer, with disposable accounts and an empty database.
- Every menu page passed at 1280 and 390 px: no script errors, failed requests, error messages or horizontal overflow. Direct access to pages outside a role was refused.
- Found and fixed: focus did not move into the phone menu when it opened.
- Not covered: filling in forms and completing workflows by clicking, pages with data in them, graduate-only pages, real phones, screen readers, email delivery.

## Continuation pass — web defects & dashboard tiles (2026-12-24, local on `staging/phase-20-neon` @ `e9feeeac37a75ffc3c90246d4d2566a60bdbe42f`)
- **Last completed task:** Fixed verified frontend defects and added the remaining Bento summary cards using existing API contracts only (no backend, Prisma, database, Render, or GitHub changes).
- **Files changed:**
  - `apps/web/src/components/portal-gate.tsx`: Replaced broken `<a href="">Try again</a>` on unreachable server state with a real `<button type="button">` that re-runs `loadSession()`.
  - `apps/web/src/components/bento.tsx`: Added non-nested `Retry` + `Open page` recovery controls on errored Bento tiles.
  - `apps/web/src/lib/dashboard-tiles.ts`: Added candidate **Attendance** and **Next session** tiles (`/attendance/me`) and staff **Upcoming sessions** tile (`/attendance/sessions`, gated by `/staff/attendance`).
  - `apps/web/src/app/candidate/page.tsx`: Added **Grades & transcript** Bento summary card from existing `/degree/enrollments/mine` + `/degree/enrollments/:id/transcript` endpoints, plus a `Retry` button on application load errors.
  - `apps/web/src/app/staff/handoffs/page.tsx`: Reset `linkedType` to `APPLICATION` when switching `fromOffice` away from `ODPA`, cleared `toOffice` when matching `fromOffice`, and added inline validation requiring a note before `complete`/`return`/`resubmit`/`cancel`.
  - `apps/web/src/app/staff/email/page.tsx`: Separated `error` (`role="alert"`) and `notice` (`role="status"`), added `Retry` on load failure, and replaced perpetual `Loading…` state when requests fail.
  - `apps/web/src/components/staff-invite.tsx`: Separated `error` (`role="alert"`) and `notice` (`role="status"`), and added a `Manage invitations` link to `/staff/email`.
  - `apps/web/src/app/staff/cadets/page.tsx`: Replaced blocking `window.confirm(...)` with inline `Confirm` / `Cancel` controls inside the table row for iframe/mobile reliability.
  - `apps/web/src/lib/offices.ts`: Explicitly documented intentional open staff access to `/staff/search` (server filters each result section by permission).
  - `apps/web/src/app/globals.css`: Added minimal styles for `.bento-actions`, `.inline-status-control`, and `.inline-status-actions` using existing tokens.
- **Verified checks:**
  - `compile_applet` (`next build`): passed (exit code 0).
  - `lint_applet` (`@pmc-ocs/shared` and `@pmc-ocs/web` `tsc --noEmit`): passed (exit code 0).
  - Pure logic assertions via Node 22 for `canOpen` / `officesFor` and new `Attendance`, `Next session`, and `Upcoming sessions` tile readers: passed.
  - Dev server HTTP check returned `200` on `/`, `/candidate`, `/staff`, `/staff/handoffs`, `/staff/email`, `/staff/cadets`, `/staff/command`, and `/staff/search`.
- **Known defects / limitations not changed in this environment:**
  - `apps/api` and `database/` were kept untouched: API runtime dependencies (`argon2`, `prisma`, NestJS) are not installed in this frontend-only preview workspace, and no Neon PostgreSQL instance is connected here.
  - Unresolved backend security items (documented in audit, require API-capable branch/CI environment): explicitly set `NODE_ENV=production` on Render production API (critical for `Secure` cookies and preventing raw token leakage on mail failure); add `trust proxy` (`1`), security headers (`helmet`), and CSRF/`Origin` verification in `apps/api/src/main.ts`; widen `apps/api/src/search/search.service.ts` non-staff exclusion from `"OFFICER_CANDIDATE"` to `["OFFICER_CANDIDATE", "APPLICANT", "CADET"]`; add automated tests for staff invitations and email history.
  - No `.git` remote exists in `/app/applet`; nothing was pushed to GitHub.
  - Signed-in browser click-through with populated role accounts and live Gmail inbox verification remain untested.

## Remaining (roadmap order)
1. Sign-in-based browser verification of every function with populated data, per role (Batches 1–2).
2. Backend security hardening (`NODE_ENV=production` on Render prod, `trust proxy`, `helmet`, CSRF/Origin check, `search.service.ts` non-staff role list) and invitation/email automated tests.
3. Policy decisions: per-phase curriculum subject list (4 minor + 4 major × 8 phases vs. current 72-entry catalog), per-instructor grading scope / grade-release step, and position-classification-to-permission mapping.
4. Batch 16 production release checklist in `docs/development/production-readiness.md`.

## Blockers and questions
- The new curriculum rule (4 minor + 4 major in each of 8 phases) needs the subject list per phase. The catalog has only 8 entries each.
- Signed-in testing needs test accounts per role on staging.
- Local AI Studio sandbox has no live API server, no Neon DB connectivity, and no Git push remote.

## Next action
Sync the verified `apps/web` changes (without AI Studio local `package.json`/lockfile edits) back to a branch off `staging/phase-20-neon`, then run CI + the API security hardening patch and Batch 16 populated-data staging click-through in an API+DB environment before approving production release steps.
