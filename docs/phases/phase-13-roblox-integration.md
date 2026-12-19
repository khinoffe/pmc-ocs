# Phase 13 — Roblox Integration

## Objective
Provide a secure, optional link between an OCS account and its Roblox identity. The platform remains a fictional Roblox roleplay management system; Roblox identity is not a substitute for real-world identity.

## Data minimization
- Use Roblox UserId as the stable external identifier.
- Treat Roblox username and display name as mutable profile attributes.
- Do not collect legal names, home addresses, dates of birth, phone numbers, or other real-world identity data for account linking.
- Keep Roblox API credentials server-side. Never return secrets to the browser or include them in logs.

## Integration boundaries
- Use a provider adapter so Roblox API details do not leak into application modules.
- Verify ownership through a Roblox-supported OAuth or challenge flow; never trust a client-submitted UserId or username as proof of ownership.
- Make linking idempotent and enforce one Roblox UserId per OCS account and one OCS account per Roblox UserId.
- Support unlinking only after authenticated confirmation and audit the action.
- Treat profile and group data as external, potentially stale data.
- Group membership/rank synchronization is read-only by default. Do not change Roblox group roles from OCS without a separately reviewed permission model and explicit configuration.

## Security and reliability
- Validate provider responses and identifiers.
- Apply request timeouts, bounded retries, rate limits, and safe error messages.
- Store only required provider identifiers and timestamps.
- Audit link, unlink, verification failure, and synchronization events without logging tokens.
- Provide a disabled-by-default integration mode for environments without Roblox credentials.
- Test with mocked provider responses in CI; reserve live calls for a non-production acceptance environment.

## Planned implementation checklist
- [ ] Confirm the current Roblox-supported OAuth / identity verification flow and API scopes.
- [ ] Add account-link schema and additive migration.
- [ ] Add provider adapter with typed responses and timeout/error handling.
- [ ] Add authenticated start/callback/status/unlink endpoints with CSRF/state protection.
- [ ] Add a minimal account-link UI.
- [ ] Add audit events and rate-limit coverage.
- [ ] Add unit and integration tests with mocked provider responses.
- [ ] Verify no secrets or real-world personal data are exposed.
- [ ] Complete live non-production validation after credentials and Roblox app configuration are supplied.

## Acceptance boundary
Automated tests can validate the provider adapter and local link lifecycle. Live Roblox authentication, scopes, and group data cannot be marked accepted until tested with a configured Roblox application and non-production credentials.
