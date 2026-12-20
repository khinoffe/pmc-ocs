# Phase 12 — Notifications

## Status
Implementation and automated verification passed on `phase/12-notifications`. This phase is not merged or deployed.

## Purpose
Provide a unified notification center for applicants, cadets, instructors, ODPA staff, and School Command. Notifications must be scoped to the recipient and must not expose records or actions the recipient is not authorized to access.

## Notification events
- Application submission and status changes.
- Screening results, exam results, and interview schedules.
- Academic announcements and grade updates.
- Discipline case assignment, decision, appeal, and closure notices. Use generic copy only; never include evidence, witness details, investigation notes, or internal deliberations.
- Staff assignments, approval-required notices, and system updates.

## Channels
- In-app notifications, enabled by default.
- Email notifications, disabled by default; delivery requires explicit opt-in, a verified email address, and configured Gmail API OAuth credentials.
- Push notifications are deferred.

## Privacy and access
- Every notification belongs to one user.
- List, unread count, mark-read, mark-all-read, and preferences are scoped to the authenticated user.
- Deep links are internal paths only; the destination module enforces its own authorization.
- Notification metadata must remain minimal and must not contain passwords, tokens, private evidence URLs, or real-world personal data.
- Email delivery failures must not roll back the source business action.

## Implemented and verified
- [x] Notification and preference schema with additive PostgreSQL migration.
- [x] Authenticated recipient-scoped API for listing, unread count, marking one/all read, and preferences.
- [x] In-app enabled by default; email opt-in disabled by default and requires a verified email.
- [x] Gmail API email delivery using a server-side OAuth refresh token.
- [x] Notification center UI and category preference controls.
- [x] Application submission/status, exam result, interview schedule, grade update, discipline assignment/decision/dismissal/appeal/closure, and published announcement event hooks.
- [x] Unit tests for recipient isolation, default preferences, email opt-in, and safe internal links.
- [x] Authenticated integration tests for cross-user isolation, unread count, read operations, and preference updates.
- [x] CI passed at implementation commit `89a71aaa5da7e3a50fe0a8461c96a38168e516b9`: migrations, API unit tests, API typecheck/build, existing module integration checks, notification integration checks, and web build.

## Remaining before merge/deployment
- [ ] Manual acceptance with applicant, cadet, staff, and School Command accounts.
- [ ] Test actual Resend email delivery in a non-production environment with verified test addresses.
- [ ] Add notification hooks for remaining approval workflows as their business modules are finalized.
- [ ] Confirm navigation placement and final UI styling.
