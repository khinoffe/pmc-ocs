# Phase 20 — Integration, Soft-Launch Readiness & Acceptance

**Status:** Readiness audit and release-gate definition  
**Baseline audited:** `phase/12-notifications` at `e137400aa01ada0b0fcef36e65c0cb730d01eec4`  
**Audit date:** 2026-12-21

> This document records repository topology and release gates. It does not certify the application as production-ready, merge feature branches, run production migrations, or authorize deployment.

## 1. Release decision

**Current decision: NO-GO for public soft launch.**

The production baseline is live and its existing CI/migration history is healthy, but Phases 14–19 are not integrated into that baseline. Multiple draft pull requests depend on incompatible Phase 15 foundations. Critical operational acceptance remains unverified: complete candidate-to-cadet lifecycle, COR issuance/download, transcript rendering, attendance and graduation workflows, live email delivery, Roblox identity verification (if required), and browser-level regression testing.

## 2. Confirmed branch and pull-request topology

| Workstream | PR | Head branch | Base branch | Current status |
|---|---:|---|---|---|
| Phase 14 — COR / degree progression | #32 | `feature/phase-14-cor-automation` | `phase/12-notifications` | Draft; mergeable |
| Phase 15 — transcripts | #33 | `feature/phase-15-academic-transcripts` | `feature/phase-14-cor-automation` | Draft; mergeable |
| Phase 16 — attendance | #25 | `feature/phase-16-attendance-performance` | `feature/phase-15-academic-records` | Draft; mergeable |
| Phase 17 — conduct/hearings | #26 | `feature/phase-17-conduct-discipline` | `feature/phase-16-attendance-performance` | Draft; mergeable |
| Phase 18 — graduation/commissioning | #27 | `feature/phase-18-graduation-commissioning` | `feature/phase-17-conduct-discipline` | Draft; mergeable |
| Phase 19 — alumni | #28 | `feature/phase-19-alumni-management` | `feature/phase-18-graduation-commissioning` | Draft; mergeable |
| Phase 13 — reports | #29 | `feature/phase-13-reports-analytics` | `phase/12-notifications` | Open; not yet merged |
| Phase 13 — Roblox integration | #16 | `phase/13-roblox-integration` | Separate integration branch | Draft; not mergeable |

### Blocking dependency conflict

PR #33 and PR #25 do **not** share the same Phase 15 parent:

- PR #33 is based on Phase 14 PR #32 (`feature/phase-14-cor-automation`, commit `4ed7698`).
- PR #25 is based on `feature/phase-15-academic-records` (commit `b8e40b1`).

Therefore PRs #25–#28 form a separate stacked chain. They cannot be treated as a continuation of PR #33 merely because both are labelled Phase 15. Do not merge both Phase 15 variants or merge PR #25–#28 as-is into the live branch.

**Required reconciliation:** choose one Phase 14 implementation and one Phase 15 implementation, then rebase/cherry-pick or port the attendance changes onto that single chain. Re-run migration ordering, schema validation, API tests, web build, and feature-specific tests after reconciliation. Keep the alternate branch intact until the chosen chain passes review.

### Other independent work

- PR #29 (Reports) is based directly on the live Phase 12 baseline and may be reviewed as an independent workstream. Its new permissions/seed data and report-specific tests must be checked before merge.
- PR #16 (Roblox integration) is not merge-ready. Keep Roblox sign-in/group sync out of the launch-critical path unless leadership explicitly makes Roblox verification a launch requirement. No production Roblox credentials or successful live verification have been established in this audit.


## 2A. Deeper ancestry comparison (confirmed 2026-12-21)

A Git commit comparison confirms this is not a simple pull-request base-label error:

- Phase 14 PR #32 is a clean 16-commit descendant of the live Phase 12 commit.
- Phase 15 PR #33 is a clean 3-commit descendant of PR #32.
- Phase 16 PR #25 is a clean 14-commit descendant of the alternate `feature/phase-15-academic-records` commit.
- Comparing the alternate Phase 15 base (`b8e40b1`) to the PR #33 transcript head (`ee26b9c`) reports a divergence of **116 commits ahead and 49 behind**.
- Comparing the PR #33 transcript head to the Phase 16 head (`6333b0e`) reports **63 commits ahead and 116 behind**.

The Phase 16 chain therefore contains substantial unrelated/alternate history, not just its attendance feature. Its diff from the alternate Phase 15 base includes a Prisma schema change, attendance migration, API module/service/controller, candidate/staff pages, and edits to exams/academics pages. The alternate history also contains separate COR/transcript/discipline/notification implementations and additional web assets. Blindly retargeting PR #25 or merging its full branch would risk replacing or duplicating the canonical Phase 14/15 work and may disturb the live Phase 12 foundation.

**Safe integration decision:** retain PR #32 and #33 as the canonical Phase 14/15 line for now. Do not merge or retarget PR #25–#28. Port the attendance feature as a focused change onto a new branch based on PR #33, manually reconciling `schema.prisma`, `app.module.ts`, and the touched exams/academics pages. Then rebuild the Phase 17–19 chain on top of that new Phase 16 head. Preserve the old PRs as read-only references until the new chain passes CI and feature-specific tests.

The available GitHub operations in this workflow do not provide a safe automatic rebase/cherry-pick with conflict resolution. Do not manufacture a merged tree by copying entire files from the alternate branch; schema and module edits require a semantic merge and tests.

## 2B. Phase 16 port created

A clean port branch has now been created from the canonical Phase 15 transcript head:

- New branch: `feature/phase-16-attendance-port`
- PR: [#36 — Phase 16: port attendance onto canonical transcript chain](https://github.com/khinoffe/pmc-ocs/pull/36)
- Base: `feature/phase-15-academic-transcripts` at `ee26b9c`
- Head: `a6a7f3f`
- Scope: attendance schema/models, migration, API module/controller/service, candidate attendance page, staff attendance page, and Phase 16 notes.
- Existing canonical attendance permissions `attendance.read` and `attendance.manage` are reused; no seed changes are required.
- GitHub reports the PR as clean/mergeable. Its quality workflow was queued at the time of this update; no passing result is claimed yet.

This is a focused port of the attendance files, not a merge of the alternate Phase 16 branch. PR #25 remains untouched. The port still requires CI completion, feature-specific tests, and browser acceptance before it can be merged.

## 2C. Phase 17 hearing port created

A focused Phase 17 branch has been created on top of the canonical Phase 16 port:

- Branch: `feature/phase-17-hearings-port`
- PR: [#37 — Phase 17: conduct hearings and disciplinary due process](https://github.com/khinoffe/pmc-ocs/pull/37)
- Base: `feature/phase-16-attendance-port` at `a6a7f3f`
- Head: `babe107`
- Scope: hearing schema/migration, secure scheduling and lifecycle API, candidate-safe notices, staff hearing controls, NotificationsService integration, audit and case timeline events.
- Authority: assigned case officer or authorized School Command / ODPA oversight; subject and reporting party cannot administer hearings.
- GitHub reports the PR as clean/mergeable. Quality workflow is queued; no passing result is claimed yet.

This PR does not import the alternate PR #26 branch. It preserves the canonical discipline model and permission model. Feature-specific tests and browser acceptance remain open.

## 3. Integration gates

### Gate A — Source and schema consolidation
- [ ] Select the canonical Phase 14 COR implementation; close or supersede the duplicate only after its unique changes are reconciled.
- [ ] Select the canonical Phase 15 transcript implementation.
- [ ] Rebase/port Phase 16 attendance onto the selected Phase 15 chain.
- [ ] Reconcile Phases 17, 18 and 19 sequentially on that same chain.
- [ ] Review all Prisma schema changes for duplicate models, incompatible enum changes, and migration ordering.
- [ ] Confirm clean-database migration from zero through the complete selected chain.
- [ ] Confirm seed idempotency for roles, permissions, departments, nine program codes (BMS/BML/BNS, MMS/MML/MNS, DMS/DML/DNS), and six phases per program.
- [ ] Add subjects only from an approved curriculum; do not invent subject lists or grading policy.

### Gate B — Candidate and registrar lifecycle
- [ ] Candidate can register/sign in and access only their own records.
- [ ] Candidate can submit application requirements and see review/correction status.
- [ ] Registrar can review documents and decide applications with server-side permission checks.
- [ ] Degree progression enforces completed prerequisite degree before Master's/Doctorate enrollment.
- [ ] Approval creates exactly one intended enrollment and preserves an audit event.
- [ ] COR issuance is idempotent, uniquely numbered, verifiable, and downloadable only by authorized owner/staff.
- [ ] COR PDF uses approved OCS crest and PMC seal assets, correct identity/program fields, and a verifiable barcode/QR payload.
- [ ] Email notices are delivered through the configured provider with working links and no secrets exposed.

### Gate C — Academic records and training
- [ ] Transcript is restricted to its owner and authorized staff.
- [ ] Transcript includes correct subjects, assessments, scores, remarks, and timestamps.
- [ ] Any percentage/GPA/pass-fail calculation follows an approved written grading policy; descriptive percentages must not be presented as official GPA.
- [ ] Attendance sessions and per-cadet status transitions are tested, including duplicate attendance and unauthorized edits.
- [ ] Conduct cases enforce assigned-role/office scope, confidentiality, hearing/appeal history, and evidence-download authorization.
- [ ] Graduation clearance checks all required areas and cannot be bypassed by direct API calls.
- [ ] Commissioning and alumni activation require a valid graduate record and preserve immutable history.

### Gate D — Security, privacy and operations
- [ ] Verify every route's role/permission guard; test candidate self-access and cross-candidate denial.
- [ ] Review discipline queue permissions so broad queue access does not unintentionally expose confidential case details.
- [ ] Validate upload size, MIME type and file signature; reject malformed or oversized files.
- [ ] Verify rate limits and authentication/session behavior in the deployed environment.
- [ ] Confirm only necessary Roblox roleplay profile fields are collected; avoid real-world sensitive personal data.
- [ ] Confirm email sender, web origin, reset/verification links, and delivery logs in staging.
- [ ] Confirm backups, restore procedure, migration rollback/recovery plan, error monitoring, and incident contact.
- [ ] Keep production database/provider configuration unchanged until an approved migration and backup plan exists.

### Gate E — Browser acceptance and soft launch
- [ ] Test current Android mobile viewport and desktop/tablet layouts.
- [ ] Verify public homepage remains informational; login and registration remain separate pages.
- [ ] Test candidate, registrar, instructor, department staff, and administrator journeys using non-production test accounts.
- [ ] Verify navigation, loading/empty/error states, file previews/downloads, forms, and session expiry.
- [ ] Complete an end-to-end scenario: recruitment → application → screening → selection → enrollment → COR → training → grading/attendance → clearance → graduation → alumni.
- [ ] Capture test evidence and resolve all critical/high severity defects.
- [ ] Obtain explicit owner approval before production migrations, deployment, or public announcement.

## 4. Minimum automated test matrix

| Area | Required automated coverage |
|---|---|
| Authorization | Candidate A cannot read/update Candidate B records; unauthorized staff roles receive 403 |
| Degree progression | Bachelor's → Master's and Master's → Doctorate allowed only after completion; invalid jumps rejected |
| COR | Unique number, valid/invalid/revoked verification, owner-only download, duplicate issuance protection |
| Transcripts | Correct enrollment scope, grade aggregation, no GPA inference without policy |
| Attendance | Duplicate session/record handling, status validation, summary calculations |
| Discipline | Case visibility scope, assignment rules, hearing transitions, evidence access |
| Graduation | Missing clearance blocks completion; all-clear path is atomic and auditable |
| Alumni | Only eligible graduates activate; unique alumni number and source snapshot are preserved |
| Reports | Permission checks, filters, date boundaries, and aggregate correctness |
| Notifications | Recipient isolation, delivery failure handling, valid URLs, no secret leakage |

A green generic monorepo workflow is necessary but does not replace these feature-specific tests.

## 5. External configuration and policy decisions

Before staging acceptance, verify the exact environment-variable names expected by the selected implementation. The Phase 14 alternative documentation refers to Resend-specific variables while the live API baseline uses Gmail-related configuration; do not assume those are interchangeable. Standardize the provider and URL variables before testing COR and notification delivery.

The following decisions require owner/leadership approval rather than engineering assumptions:

1. Is Roblox OAuth/group verification mandatory for initial launch, or optional/deferred?
2. What is the official grading scale, GPA formula, subject-unit weighting, and passing rule?
3. Which curriculum subjects belong to each of the nine programs and six phases?
4. Who may view unassigned disciplinary cases and private evidence?
5. Is a COR/transcript/certificate a generated PDF attachment, a secure portal download, or both?

## 6. Deployment guardrails

- Current production API baseline remains `phase/12-notifications` at `e137400aa01ada0b0fcef36e65c0cb730d01eec4`.
- Production API auto-deploy is disabled; a merge alone does not guarantee an API deployment.
- Production API uses Neon PostgreSQL. Do not switch it to the separate Render PostgreSQL instance without explicit approval.
- Do not run seed or migration commands against production as part of this readiness phase.
- First validate the complete selected chain in an isolated/staging database, take a verified backup, then request approval for production migration and deployment.

## 7. Phase 20 exit criteria

Phase 20 is complete only when:
1. One coherent Phase 14–19 branch chain is selected and reviewed.
2. All selected migrations and seeds pass on a clean staging database.
3. Required feature-specific tests pass.
4. Candidate and staff end-to-end workflows pass browser acceptance.
5. Email, file storage/download, COR and transcript behavior are verified in staging.
6. Security/privacy review has no unresolved critical/high findings.
7. Owner signs off on launch scope and explicitly authorizes production release.

**Until all exit criteria are met, status remains: NOT READY FOR PUBLIC SOFT LAUNCH.**


## 2D. Phase 18/19 clean continuation update (2026-12-21)

The canonical port chain has continued beyond Phase 17:

- Phase 18 branch: `feature/phase-18-graduation-port`, PR [#38](https://github.com/khinoffe/pmc-ocs/pull/38), based on PR #37.
- Phase 19 branch: `feature/phase-19-alumni-port`, PR [#39](https://github.com/khinoffe/pmc-ocs/pull/39), based on PR #38.
- Phase 19 includes the alumni registry, unique alumni number, eligible-graduate activation, commissioning snapshot, private staff directory, candidate self-service, and audit events.
- PR #39 is draft/open. CI has not yet produced a workflow run for its latest head; no passing result is claimed.
- PR #38's current quality workflow completed with a unit-test failure in the pre-existing discipline case-detail test: `subject-facing case detail omits internal investigation and evidence records` failed with `Cannot read properties of undefined (reading 'map')`. Prisma generation, schema validation, and migration application passed before the unit-test stage; subsequent typecheck/build/integration/web steps were skipped.
- The Phase 18 failure must be corrected and rerun before PR #39 can be treated as validated. It is a Phase 17 discipline test/implementation issue, not evidence that Phase 19 passed or failed.

The earlier PR #25–#28 alternate stack remains untouched. Continue using the canonical port chain only: PR #32 → #33 → #36 → #37 → #38 → #39. Do not merge or deploy until each prerequisite is accepted and the entire selected migration chain passes staging and feature-specific tests.


## 2E. Discipline case-detail regression fix and Phase 20 validation state (2026-12-21)

The Phase 18 quality failure was traced to the subject-safe case-detail serializer mapping `record.hearings` when older test fixtures (and any compatible record shape without the optional relation) omit that property.

- Fixed in Phase 17 branch `feature/phase-17-hearings-port`: candidate-safe serialization now uses `(record.hearings ?? []).map(...)`, returning an empty hearing list when no relation is present.
- Added a regression test in `apps/api/test/discipline.service.test.ts` for a subject-facing case detail with `hearings: undefined`; it also asserts internal events and evidence remain excluded.
- The same defensive service fix was applied to the Phase 18 and Phase 19 branches so each draft stack has the correction in its own tree.
- Latest CI runs are in progress/queued for the updated Phase 17, Phase 18 and Phase 19 heads. No green result is claimed until all workflow jobs complete.
- The earlier failing run's Prisma generation, schema validation and isolated migration stage passed; API unit tests stopped the workflow before typecheck, API build, integration suites and web build. These must all complete successfully on the corrected commits.

### Phase 20 current execution status

**Release status remains NO-GO.** The failure has a targeted code correction and regression coverage, but end-to-end acceptance is still outstanding.

Canonical draft chain under validation:
`#32 → #33 → #36 → #37 → #38 → #39`

Immediate gates:
1. [ ] Corrected Phase 17 CI passes, including the new missing-hearing regression test.
2. [ ] Phase 18 CI passes on the updated base/head.
3. [ ] Phase 19 CI passes on the updated base/head.
4. [ ] Full selected migration chain validates on a clean disposable PostgreSQL database.
5. [ ] Add/verify dedicated tests for Phase 14 degree progression/COR, Phase 15 transcript, Phase 16 attendance, Phase 18 clearance/graduation/commissioning, and Phase 19 alumni eligibility/access.
6. [ ] Browser acceptance on mobile and desktop with non-production accounts.
7. [ ] Staging email delivery, COR/transcript download, and operational recovery checks.
8. [ ] Explicit owner approval before any production migration, merge, or deployment.

No production data, database configuration, Render service, or live deployment has been changed by this correction.


## 2F. Corrected CI and clean migration-chain result (2026-12-21)

The discipline detail rendering fix is now verified by GitHub Actions on all three dependent branches:

| PR | Corrected head | Quality workflow |
|---|---|---|
| #37 — Phase 17 | `00557fa5d15cd36ad7b36d255efba97a75f44fd2` | Passed |
| #38 — Phase 18 | `b748eb1b39c1cd6f4bf833365bb679e75d7a4b6b` | Passed |
| #39 — Phase 19 | `f598ec0a7848a8d0d0853bb074c1f13be34abd8e` | Passed |

The successful quality workflows completed Prisma schema generation/validation, applied all migrations on the disposable PostgreSQL database, ran the seed command, passed API typecheck/build, and completed the web production build. The Phase 17 regression test is included in the branch. This validates the selected cumulative migration chain through Phase 19 in CI's isolated database; it does not validate production Neon or staging data.

The seed output confirms the nine degree program codes and six phases per program were seeded in the CI database. It does not establish that subjects or grading rules have been configured.

### Updated gate status

- [x] Corrected Phase 17 CI passes, including missing-hearing regression coverage.
- [x] Phase 18 CI passes on the updated chain.
- [x] Phase 19 CI passes on the updated chain.
- [x] Cumulative selected migrations apply successfully on clean disposable PostgreSQL in CI.
- [x] Seed command completes in CI and reports nine six-phase degree programs.
- [ ] Dedicated feature-specific automated tests for degree progression/COR, transcripts, attendance, graduation/commissioning, and alumni.
- [ ] Browser acceptance on mobile and desktop.
- [ ] Staging verification for email delivery, COR/transcript downloads, and operational recovery.
- [ ] Security/privacy review and owner approval.

### Remaining automated-test gap

The three corrected CI workflows are green, but the changed-file audit shows no dedicated test files added by PR #32, #33, #36, #38 or #39. PR #37 adds the discipline service regression test. The generic workflow therefore proves compile/build/migration health, not complete business-rule coverage for the new modules. Phase 20 remains NO-GO until the missing module-specific tests and staging/browser gates are closed.

No production database, Render service, live configuration, merge state, or deployment was changed during this validation.


## 2G. Phase 20 module-specific test expansion (2026-12-21)

The cumulative Phase 19 branch now includes focused automated tests beyond the earlier discipline regression coverage.

- `apps/api/test/attendance.service.test.ts` covers duplicate candidate attendance entries, invalid status/session type, end-before-start, transactional session creation/audit, status changes with old/new audit metadata, and missing attendance entries.
- `apps/api/test/graduation.service.test.ts` covers all-five-clearance gating, NOT_CLEARED blocking, invalid graduation dates, transactional graduation/cadet status/audit/notification, and commissioning eligibility and required rank/unit/position.
- `apps/api/test/alumni.service.test.ts` covers issued-graduation eligibility, duplicate prevention, commissioning snapshot data, reactivation after graduation revocation, empty updates, and invalid status filters.
- `apps/api/test/degree-progression.service.test.ts` covers bachelor's entry, master's/doctorate prerequisites, prerequisite enrollment linking, inactive-account rejection, and duplicate open-application prevention.
- `apps/api/test/transcript.service.test.ts` covers descriptive assessment/subject/aggregate calculations, candidate self-access isolation, and authorized registrar access.

The alumni invalid-status test initially expected a rejected promise, but the service validates synchronously. The assertion was corrected to `assert.throws`. The cumulative Phase 19 head `35b44cdef41a16bafba1601e7a4d81766d1d42de` then passed GitHub Actions quality workflow run `50799445106`, including the unit-test, typecheck/build, integration and web build stages.

Transcript calculation is intentionally descriptive: aggregate percentages are total earned score divided by total possible score across graded assessments. They are not weighted by subject units, and no official GPA, grade point, pass mark or promotion decision is inferred. Academic policy must be approved before official transcript interpretation is enabled.

### Revised automated-test gate

- [x] Phase 17 missing-hearing regression test.
- [x] Phase 16 attendance service tests.
- [x] Phase 18 graduation and commissioning service tests.
- [x] Phase 19 alumni eligibility and update tests.
- [x] Phase 14 degree progression tests.
- [x] Phase 15 transcript calculation and access tests.
- [ ] Dedicated Phase 14 COR issuance/download/verification tests.
- [ ] Registrar authorization/controller integration tests across the new endpoints.
- [ ] Browser acceptance on mobile and desktop.
- [ ] Staging verification for email delivery, COR/transcript downloads, and operational recovery.
- [ ] Security/privacy review and owner approval.

This passing CI result is isolated to the PR branch and disposable CI database. It does not mean the PRs are merged, deployed, or validated against production Neon. Release status remains **NO-GO**.


## 2H. Admission document retrieval and candidate/registrar workflow UI (2026-12-21)

The canonical Phase 19 branch has now received additional admission-document handling and UI work:

- Candidate and registrar document download routes were added. Candidate access is restricted to the owning application; registrar access requires `registration.manage`.
- Download tests cover candidate ownership, registrar access, missing submissions, missing stored bytes, and controller permission metadata.
- Registrar queue selection now returns document metadata only; binary `content` and internal `storageKey` are excluded from the queue response. A focused test asserts this selection contract.
- Registrar page `/staff/degree-applications` supports queue review, file download, per-document accept/reject, and application approval/correction/rejection.
- Candidate page `/candidate/degree-applications` supports program selection, application creation, PDF/PNG/JPEG upload (5 MB client-side limit, with server-side validation authoritative), document download, application submission, and status/COR display.

The prior document-upload security test suite passed in quality workflow `50800689170`. The document-download and registrar queue changes passed quality workflow `50801747482` on the then-current PR #39 head. The newest candidate/registrar UI commits are awaiting a fresh quality workflow result at the time of this update.

### Remaining gates

- [ ] Confirm latest PR #39 quality workflow after candidate UI changes.
- [ ] Browser acceptance of candidate and registrar flows on mobile and desktop.
- [ ] Confirm candidate API response payloads and large-file behavior against staging.
- [ ] Verify COR issuance, generation/branding, and candidate/registrar download in staging.
- [ ] Verify email notifications and operational recovery in staging.
- [ ] Security/privacy review and owner approval.

This work remains on draft PR #39, stacked on the preceding draft phases. No PR was merged, no production migration or seed was run, and no Render deployment or production database configuration was changed. Release status remains **NO-GO**.


## 2I. Candidate response payload minimization (2026-12-21)

A follow-up data-exposure review found that the candidate's application-list query included full admission document and COR records. Although the candidate is authenticated and owner-scoped, returning binary columns in routine list responses is unnecessary and can substantially inflate response payloads.

The query now selects only admission document metadata and safe COR fields. Stored admission document bytes, storage keys, COR PDF bytes, and COR storage keys are excluded. Dedicated download endpoints remain the only file retrieval path.

A focused service test asserts that candidate application-list selections exclude those binary/storage fields. The new change is awaiting its own quality workflow run. This is a response minimization safeguard, not a substitute for the separate owner checks on download endpoints.


## 2J. Registrar approval gate completeness (2026-12-21)

Review of the registrar page found that its approval button was initially checking only the submitted document rows. A required document that had not yet been uploaded was therefore not represented in the UI's acceptance calculation, although the API independently rejected incomplete applications.

The registrar queue now includes active program requirement definitions (without file bytes), and the page checks every active required requirement against an ACCEPTED submission before enabling approval. Missing required documents are displayed explicitly. A focused queue-selection test verifies the active requirement relation is loaded while binary columns remain excluded.

This follow-up is part of the latest unvalidated PR #39 changes. It must pass CI and browser acceptance before the registrar workflow can be considered ready.


## 2K. Separate public homepage and authentication page (2026-12-21)

A route audit found the public homepage still contained the login form and session-restoration logic, contrary to the product requirement that the homepage remain an informational public landing page.

The Phase 19 branch now:
- Removes credential inputs, login/logout actions, and authenticated workspace rendering from `/`.
- Keeps public academy messaging, recruitment cycles, announcements, and public navigation on the homepage.
- Adds a dedicated `/login` page for candidate and staff authentication, session restoration, role-aware workspace links, and sign-out.
- Adds a direct candidate degree-applications link and registrar degree-review link in the authenticated workspace where the corresponding roles are present.

The route change is included in the latest Phase 19 development branch. Quality CI and browser/mobile acceptance are required before this behavior can be accepted. This does not change the production homepage or deployment.


## 2L. Candidate transcript viewer (2026-12-21)

The canonical Phase 19 branch now includes a candidate self-service transcript page at `/candidate/transcript`.

- Loads only the authenticated candidate's enrollments from `GET /degree/enrollments/mine`.
- Retrieves the selected enrollment transcript through the owner-scoped `GET /degree/enrollments/:id/transcript` endpoint.
- Displays phases, subjects, units, assessment scores, remarks, and descriptive percentage summaries.
- Offers browser print / Save as PDF; this is not a signed server-generated official transcript PDF.
- Preserves the API's explicit statement that no GPA, pass/fail decision, or official grading interpretation is applied without an approved grading policy.

The page is included in the Phase 19 development branch. Browser/mobile acceptance and a dedicated web UI test remain outstanding. The latest candidate transcript page commit is awaiting its own CI run. No production changes were made.


## 2M. Registrar transcript workspace (2026-12-21)

The Phase 19 development branch now includes a staff-side academic transcript workspace.

- Adds a registrar enrollment index endpoint protected by `grades.read`.
- Returns a bounded list of at most 200 enrollments, newest first, with only candidate/program identity and enrollment metadata.
- Explicitly excludes COR and document binary payloads from the index response.
- Adds `/staff/degree-transcripts` for selecting an enrollment and viewing its transcript.
- Adds a staff portal link to the registrar transcript workspace.
- The workspace supports browser print / Save as PDF; a digitally signed server-generated official transcript remains outstanding.

A dedicated service test asserts the enrollment index is bounded and selects no COR/PDF payload. Latest changes are awaiting CI. No production migration, data write, merge, or deployment was performed.


## 2N. Latest Phase 17–19 CI verification (2026-12-21)

A fresh commit-specific workflow check was completed for the current heads of the canonical downstream PR chain:

| PR | Phase | Current head | Current base | Quality workflow |
|---|---|---|---|---|
| #37 | Phase 17 — hearings | `00557fa5d15cd36ad7b36d255efba97a75f44fd2` | `feature/phase-16-attendance-port` | Run #880 — passed |
| #38 | Phase 18 — graduation | `b748eb1b39c1cd6f4bf833365bb679e75d7a4b6b` | `feature/phase-17-hearings-port` | Run #881 — passed |
| #39 | Phase 19 — alumni | `8b8e4bd2d4d829c9b9cd72b5148c8421b09cb168` | `feature/phase-18-graduation-port` | Run #936 — passed |

The latest Phase 19 run completed every job successfully: Prisma client generation, schema validation, disposable-database migrations, role/permission seeding, shared/API typechecks, API unit tests, API build, API startup, recruitment integration tests, cross-module integration checks, discipline integration checks, notification integration checks, and web production build. The latest Phase 19 head also includes the registrar login JSX fragment correction and additional alumni tests for candidate user scoping, missing linked alumni records, and audited profile updates.

All three PRs remain open and in draft. Their passing workflows are CI evidence only; they do not authorize merging or deployment and do not replace browser, staging, security, or owner acceptance.

### Current Phase 20 gate position

- [x] Corrected Phase 17 quality workflow passes on the current PR #37 head.
- [x] Phase 18 quality workflow passes on the current PR #38 head.
- [x] Phase 19 quality workflow passes on the current PR #39 head.
- [x] Latest Phase 19 workflow completes the full automated pipeline, including API integration suites and web build.
- [ ] Dedicated COR issuance, download, verification, and revocation tests.
- [ ] Registrar authorization/controller integration coverage across the new endpoints.
- [ ] Mobile and desktop browser acceptance using non-production accounts.
- [ ] Staging verification of email delivery, file storage/download, COR and transcript behavior.
- [ ] Security/privacy review, operational recovery evidence, and explicit owner approval.

**Decision remains NO-GO for public soft launch.** No feature PR has been merged. No production migration, seed, database change, Render setting change, or deployment has been performed. Earlier notes in this document describing the latest Phase 19 workflow as pending are superseded by this section; the remaining browser/staging/security/approval gates are still open.


## 2O. COR acceptance-test hardening (2026-12-21)

A targeted Phase 20 test gap review found that the existing COR service suite already covered PDF signature/size validation, duplicate issuance prevention, issuance persistence, candidate ownership, revoked-download denial, issued-code verification, and unknown-code handling. The controller suite also asserts global authentication/permission guards, the `cor.manage` permission on registrar issuance, candidate self-service access, and the public verification controller's guard boundary.

The Phase 19 branch has now been extended with additional assertions:
- COR issuance records the `COR_ISSUED` audit event with actor, target type, and COR record ID.
- COR issuance rejects missing and withdrawn enrollments.
- Public verification returns `valid: false` for a revoked COR.

Test commit: `ae67b23f3a78847b18dd4db9525e8efe381bceb2` on `feature/phase-19-alumni-port`, PR #39. A new commit-specific CI run had not yet appeared at the time this note was recorded; these additional assertions are therefore **pending CI**, not yet counted as passed.

No merge, production migration, seed, database/provider change, or deployment was performed.


## 2P. Confidential discipline access review (2026-12-21)

A focused source review of the discipline service/controller confirmed several existing controls: global JWT and permission guards; subject/reporter/assigned-user case scoping; separate decision permissions for ordinary versus major/critical cases; independent appeal review; assigned-investigator/oversight evidence handling; evidence lookup scoped by both case ID and evidence ID; and private/no-store response headers for evidence downloads.

The review also added regression coverage on the Phase 19 cumulative branch:
- A subject who also holds broad `discipline.assign` permission still receives the redacted subject-facing detail view.
- A reporting party who also holds broad `discipline.assign` permission still receives the redacted reporter-facing detail view.
- An ordinary user’s case-list query is constrained to cases they reported, are subject to, or are assigned.
- Evidence retrieval is asserted to constrain the database lookup by both case ID and evidence ID.

Test commit: `cc972e03acc7d32eb739ecfca92e34b068256aa4` on PR #39. The commit-specific workflow had not appeared at the time this section was written; these new tests are pending CI and are not counted as passed.

### Review limitation

This is a source-level authorization review plus automated regression additions. It is not a live penetration test, does not validate production role assignments, and does not replace deployed endpoint tests with separate non-production accounts. A complete permissions matrix and staging/browser verification remain open.

No production changes, merges, or deployments were performed.


## 2Q. Role-boundary regression coverage (2026-12-21)

Added controller metadata regression tests to the Phase 19 cumulative feature branch to make the role boundary explicit across alumni and disciplinary workflows:

- Alumni self-service `mine` remains authenticated but does not require a staff permission; alumni directory listing requires `cadets.read`; activation and profile management require `cadets.manage`.
- Discipline controller routes are asserted against their distinct read, report, assignment, investigation, evidence, hearing, appeal, appeal-review, and closure permissions.
- Discipline decision and dismissal routes intentionally have no single controller-level permission annotation because the service enforces different decision permissions for ordinary versus major/critical cases and rejects conflicted decision-makers.

Test commit: `9b91f916113d99e7222830054f8fc0fc63946190` on PR #39. The commit-specific CI workflow had not appeared at the time this section was recorded; this new test coverage is pending CI.

This is an automated authorization-metadata regression check, not proof of live seeded-role correctness or a complete end-to-end role matrix. Staging tests with distinct candidate, registrar, instructor, ODPA, and command accounts remain required.


## 2R. Latest Phase 19 role-boundary CI result (2026-12-21)

The current Phase 19 head has advanced to `9b91f916113d99e7222830054f8fc0fc63946190` on PR #39. Its commit-specific GitHub Actions quality workflow **#945 (run ID `50805970651`) completed successfully**. The workflow's `quality` job is completed with conclusion `success`.

This passing run includes the latest role-boundary controller metadata tests described in section 2Q, together with the cumulative Phase 19 branch changes. Accordingly, the earlier statement in section 2Q that this commit's CI was pending is superseded by this result.

PR #39 remains open and draft, based on PR #38's Phase 18 branch. The successful workflow is automated CI evidence only. It does not establish browser acceptance, live staging behavior, production role assignments, a penetration-test result, or owner approval.

### Updated Phase 20 position

- [x] Phase 19 latest-head quality workflow #945 passes, including the role-boundary regression tests.
- [ ] Complete staged candidate-to-alumni end-to-end browser acceptance on mobile and desktop.
- [ ] Verify provider-backed email delivery and working links in staging.
- [ ] Verify COR and transcript generation/download behavior in staging.
- [ ] Complete operational recovery checks, including backup/restore evidence.
- [ ] Complete security/privacy acceptance with separate non-production role accounts.
- [ ] Obtain explicit owner approval before production migration, merge, deployment, or public launch.

**Release decision remains NO-GO for public soft launch.** No feature PR was merged, no production migration or seed was run, and no production database, Render configuration, or deployment was changed by this update.


## 2S. Canonical Phase 14–19 commit-specific CI sweep (2026-12-21)

A fresh commit-specific workflow sweep was performed across every current head in the selected canonical stack. All six quality workflows completed successfully:

| PR | Phase | Head commit | Quality workflow run | Result |
|---|---|---|---:|---|
| #32 | 14 — degree progression / COR | `4ed7698565c123562c5f6d34a077282fa28d3d93` | 50640251692 | Passed |
| #33 | 15 — academic transcripts | `ee26b9caf89ded04c5d738348294b20a09ea654a` | 50640852949 | Passed |
| #36 | 16 — attendance port | `a6a7f3f5993768854d90f79b2e00a97c414b800f` | 50656825238 | Passed |
| #37 | 17 — hearings / discipline | `00557fa5d15cd36ad7b36d255efba97a75f44fd2` | 50795345699 | Passed |
| #38 | 18 — graduation / commissioning | `b748eb1b39c1cd6f4bf833365bb679e75d7a4b6b` | 50795352916 | Passed |
| #39 | 19 — alumni | `9b91f916113d99e7222830054f8fc0fc63946190` | 50805970651 | Passed |

This confirms that each currently recorded head in the selected stacked chain has a successful pull-request quality workflow. It does not mean the PRs are merged or that staging, live email, browser behavior, production data, or owner approval have been accepted.

### Gate interpretation

- [x] Commit-specific quality workflow success recorded for every canonical Phase 14–19 PR head.
- [ ] Merge/release sequencing remains subject to review and explicit authorization; no PR is merged by this CI sweep.
- [ ] Staging database, provider-backed email, COR/transcript file behavior, browser acceptance, operational recovery, and final security/owner sign-off remain outstanding.

**Phase 20 remains NO-GO for public soft launch.** This sweep made no production database, Render configuration, migration, seed, merge, or deployment changes.


## 2T. Render staging-environment inventory and acceptance blocker (2026-12-21)

A read-only inventory of the connected Render workspace was completed before attempting staging acceptance.

### Observed PMC resources

| Resource | Observed configuration | Acceptance implication |
|---|---|---|
| `pmc-ocs-api` | Web service on `phase/12-notifications`; auto-deploy disabled; current deployment is live at the Phase 12 baseline; health-check path is `/api/v1/health`. | This is the protected baseline service, not a staging deployment of Phases 14–19. |
| `pmc-ocs-web` | Web service on `phase/12-notifications`; auto-deploy disabled; currently suspended by user. | Not available for current browser acceptance. |
| `pmc-ocs-web-global` | Static site on `phase/12-notifications`; auto-deploy enabled on commit; currently not suspended. | Public static-site resource exists, but it serves the Phase 12 branch, not the Phase 14–19 feature chain. |
| `pmc-ocs-db` | One available Render PostgreSQL 16 free instance in Singapore; free-instance expiry shown as 2027-01-19. | Database purpose and application connection mapping are not established by the inventory. Do not assume it is a safe staging database or migrate it. |

No separate PMC staging API, staging web service, or clearly designated staging database was found in the workspace inventory. The workspace has no Render Projects/environments grouping. The API service exposes the environment-variable key names `DATABASE_URL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL`, `JWT_ACCESS_SECRET`, and `WEB_ORIGIN`; secret values were not read. Without inspecting secret values, the API's database target and email provider configuration cannot be verified.

The API's most recent Render deployment is reported as successful and is tied to baseline commit `e137400aa01ada0b0fcef36e65c0cb730d01eec4`. The active web-service deployment and public static site do not establish that the feature stack has been deployed or that end-to-end browser behavior is working. External HTTP checks of the public endpoints could not be completed through the available inspection route in this audit.

### Staging acceptance decision

**Staging acceptance is blocked pending an explicitly designated isolated staging environment.**

Required before the next staging test run:
1. Confirm whether the existing Render PostgreSQL instance is disposable staging data or belongs to another purpose. Do not run migrations, seeds, or test writes until confirmed.
2. If it is not an isolated staging database, provision or designate a separate staging database and confirm its retention/expiry plan.
3. Provision or designate a staging API and web deployment from the canonical Phase 19 head, with auto-deploy disabled until reviewed.
4. Configure staging-only secrets and callback/origin values through Render's dashboard; do not copy production credentials or expose secret values in repository files.
5. Verify the API's health endpoint, email sandbox/provider behavior, file storage/download, and browser flows using non-production accounts.

No Render resource was created, modified, resumed, suspended, or deployed during this inventory. No environment-variable value was read or changed. No database migration, seed, or test write was run. Production remains protected and Phase 20 remains **NO-GO for public soft launch**.


## 2U. Owner database-provider decision — Neon for staging (2026-12-21)

The project owner has confirmed that Neon PostgreSQL is available and has directed that it be used for PMC OCS staging. The separate Render PostgreSQL instance is therefore **not** the selected staging database and must remain untouched.

### Required implementation boundary

- Use a dedicated Neon staging branch/database with isolated test data; do not point staging at the production Neon branch.
- Keep the production API's existing Neon connection unchanged.
- Configure the staging API's `DATABASE_URL` with the Neon staging connection string through the Render Dashboard's secret/environment-variable interface. Never commit or print the connection string.
- Keep staging deployment and auto-deploy controls separate from production. Do not modify the existing Phase 12 production API or resume the suspended production web service as part of staging setup.
- Before migrations or seeds, verify the target is the dedicated Neon staging branch/database and confirm it contains no production data.
- The Neon staging endpoint/branch identity and the existence of a separate staging Render API/web service have not yet been verified. No connection string was read or changed, no Neon database was modified, and no deployment or migration was run.

### Updated blocker and next action

The database-provider choice is resolved: **Neon**. The remaining blocker is environment isolation, not provider selection. Next, identify/confirm the dedicated Neon staging branch and provision or designate staging-only API/web services on the canonical Phase 19 code. Only after both are verified may the clean migration/seed and staging acceptance sequence begin.

Phase 20 remains **NO-GO for public soft launch** until all exit criteria and explicit owner approval are satisfied.


## 2V. Isolated staging code branch prepared (2026-12-21)

A dedicated repository branch has been created for the Phase 20 staging deployment:

- Branch: `staging/phase-20-neon`
- Exact starting commit: `9b91f916113d99e7222830054f8fc0fc63946190`
- Source: current canonical Phase 19 alumni head (PR #39).
- Purpose: staging-only deployment candidate for integration acceptance against a dedicated Neon staging database.
- This branch does not merge any feature PR into the production baseline and does not alter the existing production branch.

### Remaining staging setup requirements

- [ ] Confirm/create a separate Neon staging branch/database; production Neon must not be used for test writes.
- [ ] Verify the exact staging Neon endpoint/database identity without exposing its connection string.
- [ ] Designate or provision a staging API and web service that deploy from `staging/phase-20-neon`; keep production services unchanged.
- [ ] Add staging-only `DATABASE_URL` and other required staging secrets through the hosting dashboard.
- [ ] Verify service health and run clean migration/seed checks only after database isolation is confirmed.
- [ ] Complete browser and end-to-end acceptance using non-production accounts.

Creating the Git branch did not create or modify any Render service, Neon database, environment variable, deployment, migration, or seed. The Render PostgreSQL instance remains unused for this project. The existing production API/web resources remain unchanged.

**Current Phase 20 status:** code deployment branch prepared; Neon database isolation and staging hosting remain blockers. Public soft launch remains **NO-GO**.


## 2W. Staging build and runtime contract verified (2026-12-21)

The staging branch source configuration was inspected to avoid guessing Render build settings.

### API service

- Runtime: Node.js 22 or newer; repository package manager is pnpm 10.
- Repository root is the monorepo root; pnpm workspace includes `apps/*` and `packages/*`.
- Build path: install the frozen workspace lockfile, generate Prisma client, then run the API build.
- Start command: `pnpm --filter @pmc-ocs/api start:prod`.
- Required runtime configuration includes `DATABASE_URL`, `JWT_ACCESS_SECRET` (minimum 32 characters), and `WEB_ORIGIN`; Gmail OAuth sender variables are used by the configured notification integration.
- API global prefix is `/api/v1`; CORS permits the configured `WEB_ORIGIN`.
- Health route is expected at the existing configured health endpoint `/api/v1/health`.

### Web service

- The Next.js app is configured with `output: "export"`, so the web deployment is a static export, not a long-running Next.js server.
- Build command: `pnpm --filter @pmc-ocs/web build` after workspace dependencies are installed.
- Build-time public configuration includes `NEXT_PUBLIC_API_URL` (full API base URL including `/api/v1`) and `NEXT_PUBLIC_APP_NAME`.
- The static export should be published from the Next.js export output directory (normally `apps/web/out`); verify the actual build artifact before configuring the static-site publish directory.

### Database safety

The Prisma datasource reads `DATABASE_URL`. The migration command available in the API workspace is `pnpm --filter @pmc-ocs/api db:migrate:deploy`; do not run it until the staging-only Neon target is positively identified. Seed commands are likewise withheld until the same isolation check passes.

No Render service, environment variable, Neon branch, deployment, migration, or seed was created or changed during this source-contract review. The staging branch remains `staging/phase-20-neon` at `9b91f916113d99e7222830054f8fc0fc63946190`.


## 2X. Dedicated Neon and Render staging resources provisioned (2026-12-21)

The owner authorized creation of separate staging hosting resources. The following resources have now been created:

| Resource | Identifier / URL | Configuration |
|---|---|---|
| Neon staging branch | `staging-phase-20` / `br-dry-tree-bimqawze` | Child of production branch `br-floral-hall-bi7a66j5`; PostgreSQL 18; ready; not default |
| Render staging API | `srv-dcki9jm1egvs73erg2qg` | `pmc-ocs-staging-api`; Singapore; free; branch `staging/phase-20-neon`; auto-deploy off; health path `/api/v1/health` |
| Render staging web | `srv-dcki9lifngtc73909v90` | `pmc-ocs-staging-web`; static site; branch `staging/phase-20-neon`; auto-deploy off; publish path `apps/web/out` |

The API's staging-only environment configuration has been saved without triggering an environment-variable deploy: Neon `DATABASE_URL`, a newly generated staging-only `JWT_ACCESS_SECRET`, and `WEB_ORIGIN=https://pmc-ocs-staging-web.onrender.com`. The database connection string and secret are intentionally not recorded in this document. The static site has `NEXT_PUBLIC_API_URL=https://pmc-ocs-staging-api.onrender.com/api/v1` and `NEXT_PUBLIC_APP_NAME=PMC | Officer Candidate School`.

### Deployment observation

The initial service-creation deployments failed. A manual retry was triggered for both services after API environment configuration was saved. At the time of this update, Render reports both retry deployments as `build_in_progress`. The Render log retrieval endpoint returned HTTP 503 (log retrieval unavailable), so the build output and final outcome cannot yet be verified.

### Safety and acceptance status

- [x] Dedicated Neon child branch created and confirmed ready.
- [x] Key staging data tables checked; users, applications, cadet records, personnel records, and staff invitations each contain zero rows.
- [x] Separate staging API and static website resources created.
- [x] Staging API database URL, JWT secret, and web origin configured without reading or changing production environment variables.
- [x] Static website public API URL and app name configured.
- [ ] API and web builds complete successfully and service health is verified.
- [ ] Apply the Phase 14–19 Prisma migrations to the isolated staging branch.
- [ ] Seed staging roles/permissions and approved program/phase catalog; do not seed invented curriculum or grading rules.
- [ ] Configure and verify staging email provider using PMC OCS-specific credentials.
- [ ] Complete mobile/desktop browser and end-to-end acceptance.

No feature PR was merged. No production Neon branch, production Render service, production environment variable, production migration, seed, or deployment was changed. Phase 20 remains **NO-GO for public soft launch**.


## 2Y. Staging deployment root-cause diagnosis (2026-12-21)

The owner reported that the staging website displays a blank white screen. A fresh Render deployment/event/log inspection confirms that this is not yet a browser-level UI defect: **both staging services failed during dependency installation and never produced a successful deployment**.

### Confirmed build failure

Both services check out staging commit `9b91f916113d99e7222830054f8fc0fc63946190` on `staging/phase-20-neon`.

- API retry `dep-dckiadflot8c73dfan4g`: `build_failed`.
- Web retry `dep-dckiae59el5s73cr5fr0`: `build_failed`.
- Both build logs show pnpm workspace detection followed by `ERR_PNPM_NO_LOCKFILE`: frozen-lockfile installation cannot proceed because the repository root does not contain `pnpm-lock.yaml`.
- The web static-site logs additionally show Render's default npm dependency-install step before the configured build command; the configured pnpm command then encounters the same missing-lockfile failure.

The repository root `package.json` declares `pnpm@10.0.0`, and `pnpm-workspace.yaml` defines the monorepo. A read-only GitHub contents check confirmed that `pnpm-lock.yaml` is absent on the staging branch. Therefore, the two current Render build commands are incompatible with the repository as checked out.

### Required corrective action

1. Generate and commit a pnpm 10 workspace lockfile at repository root on the staging branch, using the repository's actual workspace manifests and dependency resolution. Do not hand-author or guess lockfile package integrity data.
2. Configure both staging Render services to use pnpm consistently and disable any unintended npm auto-install behavior for the static site; retain frozen-lockfile installation only after the lockfile exists.
3. Trigger fresh staging builds and verify API health `/api/v1/health` plus a non-empty static export at `apps/web/out`.
4. Only after both builds succeed, investigate any remaining client-side runtime/asset/API errors behind the reported white screen.
5. Do not run migrations or seeds until the staging API is live and the Neon staging target is re-confirmed.

### Current status

- [x] Root cause of both failed staging builds identified from Render logs.
- [x] Confirmed the missing root pnpm lockfile on the deployed branch.
- [ ] Generate and commit the real workspace lockfile.
- [ ] Correct static-site install behavior and redeploy both services.
- [ ] Verify API health and browser rendering.
- [ ] Continue isolated database migration, seed, and end-to-end acceptance.

The Render MCP interface available in this session exposes service creation, environment updates, deployment triggers, and inspection, but not an update operation for an existing service's build command. No Render configuration workaround was applied. No feature PR was merged, and no production resource or database was changed. Phase 20 remains **NO-GO for public soft launch**.


## 2Z. Staging lockfile generation automation added (2026-12-21)

A staging-only GitHub Actions workflow was added at `.github/workflows/prepare-staging-lockfile.yml` on branch `staging/phase-20-neon` (commit `8ac0c67fec0d274747ddfcbeefd679efa17ccc87`).

The workflow is scoped to the staging branch, uses Node 22 and pnpm 10.0.0, generates a real workspace lockfile with `pnpm install --lockfile-only --no-frozen-lockfile`, and commits only `pnpm-lock.yaml` if it changes. It does not access deployment secrets, connect to Neon, or run database commands. The lockfile itself is excluded from the path filters to avoid a self-trigger loop.

### Execution status

- [x] Lockfile-generation workflow committed to the staging branch.
- [x] Workflow is recognized by GitHub Actions as active.
- [ ] No workflow run is yet visible for the commit; lockfile generation is not confirmed.
- [ ] Verify the generated lockfile exists on the staging branch and inspect its pnpm lockfile version/workspace importer entries.
- [ ] Redeploy both Render staging services after the lockfile is present.
- [ ] Confirm API health and browser rendering.

The GitHub Actions run-list query returned zero runs at the time of this update. Therefore, this is a prepared automation step, not a successful lockfile generation. No Render build configuration was changed, no migration or seed was run, and production remains untouched. Phase 20 remains **NO-GO for public soft launch**.


## 2AA. Staging lockfile and first successful deployments (2026-12-21)

The staging lockfile automation was corrected and its second run completed successfully.

- Corrected workflow commit: `77297aafc2e361816641b98aa1a31778e879f5e0`.
- GitHub Actions workflow run #2 completed with conclusion `success`.
- The workflow generated and committed the root `pnpm-lock.yaml`.
- Lockfile commit: `236a238c6ff6fa7b3d4c78a1e2aedd1e25d8cc9e`.
- Lockfile format: pnpm lockfile version 9.0; it includes importers for the workspace projects.

Fresh Render deployments were triggered from that exact staging commit:

| Service | Deployment | Result |
|---|---|---|
| `pmc-ocs-staging-api` | `dep-dckiff2fngtc7390suj0` | Live |
| `pmc-ocs-staging-web` | `dep-dckiffivcj2c73bgcbb0` | Live |

The API build completed dependency installation, Prisma Client generation, and Nest build. Runtime logs confirm the Nest application started successfully and Render marked the API service live. The static website completed the Next.js production build, generated all 34 static pages, exported the static site, and Render marked the deployment live.

The prior missing-lockfile build failure is resolved. The static-site install phase now uses pnpm rather than the previous npm default.

### Remaining acceptance limits

- [x] Root pnpm lockfile generated and committed on the staging branch.
- [x] Staging API deployment is live from commit `236a238c6ff6fa7b3d4c78a1e2aedd1e25d8cc9e`.
- [x] Staging website deployment is live from the same commit.
- [x] API process startup and route registration confirmed in Render logs.
- [ ] Verify the health endpoint response and public website in an actual browser session.
- [ ] Confirm no blank screen, missing assets, client-side exceptions, or API CORS/runtime errors.
- [ ] Apply the selected Phase 14–19 migration chain to the isolated Neon staging branch only after migration order and seed safety are reviewed.
- [ ] Verify staging email, COR/transcript downloads, candidate/staff journeys, security/privacy, and mobile/desktop acceptance.

The successful deployments resolve the previous infrastructure build blocker, but they do not by themselves certify browser rendering or end-to-end application behavior. The reported white-screen issue therefore remains open pending browser acceptance.

No feature PR was merged. No production service, production database, production environment variable, production migration, seed, or deployment was changed. Phase 20 remains **NO-GO for public soft launch**.


## 2AB. Staging migration and seed preflight review (2026-12-21)

After both staging deployments became live, a read-only preflight was completed against the isolated Neon staging branch `br-dry-tree-bimqawze` in project `broad-term-34293488`.

### Database identity and baseline

- Connected branch database: `neondb`, schema `public`.
- Existing completed Prisma migrations: 12, through `20261219230000_phase12_notifications`.
- Staging row counts remain zero for `users`, `applications`, `cadet_records`, `personnel_records`, and `staff_invitations`.
- No migration, seed, insert, update, or delete was run during this preflight.

### Pending migration review

The staging branch contains five additive migration files beyond Phase 12:

1. `20261220150000_phase14_degree_progression_cor`
2. `20261220170000_attendance_performance`
3. `20261221100000_discipline_hearings`
4. `20261221120000_graduation_commissioning`
5. `20261221130000_alumni_management`

The reviewed SQL creates the Phase 14–19 enums, tables, indexes, and foreign-key constraints. No DROP, TRUNCATE, or data-deletion statement was found in these five migration files.

### Seed review

The configured seed entrypoint is `database/seeds/seed.ts`. It uses Prisma upserts for permissions, roles, departments, nine degree program codes, and six phases per program. It does not seed invented curriculum subjects or grading rules. Re-running the seed is designed to avoid duplicate catalog records; however, a successful live seed and post-seed role/permission verification are still pending. The seed does not create a bootstrap administrator; that remains a separate controlled operation.

### Next controlled action

The migration preflight is complete, but schema application and seed execution have not been authorized in this record. Apply only to Neon staging branch `br-dry-tree-bimqawze` after explicit owner authorization. Never substitute the production branch. After migration, verify all 17 migrations are recorded as successful, then run the idempotent catalog/role seed and inspect counts and permission assignments.

Phase 20 remains **NO-GO for public soft launch** pending actual browser acceptance, email/file verification, end-to-end testing, security review, and owner sign-off.


## 2AC. Phase 20 UI redesign opened for review (2026-12-21)

The owner reported that successful staging deployment did not produce visible interface improvements. This was correct: the previous work resolved the missing-lockfile/build blocker and did not redesign the UI.

A dedicated UI change set has now been created:

- Branch: `feature/phase-20-ui-redesign`
- Pull request: [#40 — Phase 20 UI: premium maroon-and-gold academy homepage](https://github.com/khinoffe/pmc-ocs/pull/40)
- Base: `staging/phase-20-neon`
- Head commit: `d7adc0058fac2cd59e6eb2b4cd96bc6b960885e9`
- Changed files: `apps/web/src/app/page.tsx` and `apps/web/src/app/globals.css`.

### Changes implemented in the PR

- Replaced the generic forest-green visual tokens with maroon, antique gold, and warm ivory.
- Reworked public navigation and homepage hero hierarchy.
- Added a decorative academy crest treatment using CSS and a clearer application CTA.
- Added an academy principles section for service, integrity, discipline, and leadership.
- Refined bulletin/recruitment card styling, hover states, keyboard focus visibility, and responsive layouts.

The crest treatment is a temporary typographic/CSS motif, not a replacement for the official user-supplied PMC crest artwork. The current repository tree has no public image assets available for this UI pass.

### Validation and rollout status

- GitHub Quality Checks run #970 was created for PR #40 and was queued at the time of this update.
- PR #40 remains draft and unmerged.
- The existing Render staging website still serves the previous staging branch until the UI change is accepted and deployed.
- No browser visual acceptance has been completed.
- No production files, services, deployments, or database were changed.

### Next UI milestones

1. Wait for Quality Checks and fix any failures.
2. Review the new public homepage on the staging deployment after the change is approved and deployed.
3. Extend the same visual system to the candidate and staff dashboards, shared navigation, tables, forms, empty states, and mobile layouts.
4. Test on phone and desktop; do not close the white-screen issue until real browser verification passes.

Phase 20 remains **NO-GO for public soft launch**. The UI redesign is now an explicit Phase 20 workstream rather than an assumed outcome of infrastructure work.
