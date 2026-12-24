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

## Remaining (roadmap order)
1. Sign-in-based browser verification of every function, per role (Batches 1–2).
2. Identity fields: rank, title, position, classification (Batch 3; needs a proposed migration).
3. Applicant lifecycle and examinations (Batches 5–6).
4. Academic, personnel, ODPA, interoperability (Batches 7–10).
5. High Command dashboard (Batch 11).
6. Shared services, search, pagination, states, Bento dashboards, final QA (Batches 12–16).

## Blockers and questions
- The new curriculum rule (4 minor + 4 major in each of 8 phases) needs the subject list per phase. The catalog has only 8 entries each.
- Signed-in testing needs test accounts per role on staging.

## Next action
Batch 5 remainder: check the recruitment application queue (`/applications`) the same way, including screening handoff and its decided states. Then Batch 6 examinations.
