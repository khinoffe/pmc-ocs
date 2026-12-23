# Project progress

**Objective:** a complete, reliable PMC OCS management system (fictional Roblox roleplay), improved in place. Full specification: the owner's "Master Development Prompt".

**Stage:** staging. Production has not been changed.

## Completed (merged to `staging/phase-20-neon`, deployed to staging)
- Role-based portal access; graduate-only pages; screening page size fix.
- Office portals OPAA, OTAA, ODPA.
- Curriculum assignment screen, session countdown and locking, invitation resend/revoke, record search, email history (migration `20261223120000_sessions_invitations_email`, applied to the staging database).

## Current batch: navigation and dashboard foundations (branch `fix/navigation-usability`)
- Root cause of the moving sidebar: each page rendered its own sidebar and menu links reloaded the whole document, so the sidebar was destroyed and rebuilt, lost its scroll position and received its links late.
- Fix: one sidebar rendered by the portal layout, client-side links, one shared session. Collapsible rail with remembered preference, collapsible groups, mobile drawer and bottom bar.
- Files: `components/portal-nav.tsx`, `portal-gate.tsx`, `session-context.tsx`, portal layouts, `globals.css`, all portal pages (local header removed).
- Database changes: none.
- **Pending authorization:** merge and staging deploy.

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
After approval: merge, deploy the staging web service, check navigation on staging. Then start the signed-in function audit.
