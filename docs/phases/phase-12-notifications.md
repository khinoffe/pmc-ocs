# Phase 12 — Notifications

## Status
Implementation branch created from the Phase 11 verified branch. This phase is not merged or deployed.

## Purpose
Provide a unified notification center for applicants, cadets, instructors, ODPA staff, and School Command. Notifications must be scoped to the recipient and must not expose records or actions the recipient is not authorized to access.

## Notification events
- Application submitted, status changed, correction requested, accepted, rejected, or waitlisted.
- Screening schedule, interview schedule, screening outcome, and entrance-exam result.
- Academic announcements, assessment schedules, and grade publication.
- Cadet/administrative announcements and important training updates.
- Discipline case status notices, appeal status, and required action reminders. Sensitive evidence, witness details, investigation notes, and internal deliberations must never be copied into notification text.
- Staff assignment, approval required, assignment change, and administrative task notices.
- System notices such as account/security updates.

## Channels
1. **In-app** — default enabled, stored in the database, unread count, read/unread state, history, and recipient preferences.
2. **Email** — optional per notification category, disabled by default, sent only when a verified email exists and the mail provider is configured.
3. **Push** — future extension; not part of this phase unless a supported provider is selected.

## Recipient preferences
- Per-category in-app and email toggles.
- In-app notifications remain enabled by default.
- Email delivery is opt-in and must not be assumed from account registration.
- Security-critical notices may bypass email preferences only if a later explicit policy requires it; no such bypass is enabled by default.

## Access and privacy
- Every notification is owned by one user.
- List, unread count, mark-read, mark-all-read, and preference endpoints only affect the authenticated user.
- Do not expose another user's notification IDs or preference records.
- Notification links must lead to the relevant module and the destination module must enforce its own authorization.
- Use generic discipline notification copy (for example, "There is an update to a case you are authorized to view") without including confidential case details.
- Do not put passwords, tokens, private evidence URLs, legal names, or other real-world personal data in notification payloads.
- Keep metadata minimal and avoid duplicating sensitive source records.

## API acceptance
- Authenticated list with pagination and unread/read filtering.
- Authenticated unread count.
- Mark one notification read and mark all as read.
- Get and update recipient category preferences.
- Internal service method for creating in-app notifications and optional email delivery.
- Delivery failures must not roll back the underlying application, academic, screening, or discipline action.

## UI acceptance
- Notification center page with unread count, read/unread state, date, category, and safe deep link.
- Mark as read and mark all as read.
- Preference controls by category and channel.
- Empty, loading, and error states.

## Test acceptance
- Unit tests for recipient isolation, preferences, unread count, read operations, and email opt-in behavior.
- Integration tests for authenticated notification endpoints and cross-user denial.
- Cross-module tests that verify key events create notifications for the intended recipient only.
- CI green and manual acceptance before merge/deployment.
