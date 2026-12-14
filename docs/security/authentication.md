# Authentication and Authorization Baseline

## Identity model
- `robloxUserId` is the canonical external community identifier and is unique.
- `robloxUsername` is mutable and should be refreshed from a trusted Roblox identity-verification process when available.
- Email addresses are normalized and unique when supplied.
- Real-world legal identity data is not required for this roleplay platform.

## Password and token handling
- Passwords: Argon2id hash only.
- Access tokens: short-lived signed JWTs; never place sensitive personal information in claims.
- Refresh tokens: high-entropy random values, stored only as cryptographic hashes, rotated after successful refresh, and revocable by session.
- Secrets must be injected through deployment environment variables or a managed secret store.
- Never commit `.env` files containing real values.

## Authorization
Use role-based access control (RBAC) for broad job functions and permission checks for actions. Business modules must additionally enforce record-level scope. Examples:
- An instructor can access only candidates and sessions assigned to that instructor.
- A registrar can issue registration documents but cannot inspect restricted disciplinary evidence without a separate permission.
- A disciplinary officer can access assigned cases, not all academic records by default.
- A candidate can access only their own application and academic records.

## Account provisioning
Public registration must not create privileged staff accounts. Staff accounts require a valid, single-use, expiring invitation from an authorized administrator. Candidate accounts will be linked to verified Roblox User IDs through the approved onboarding flow.

## Privacy and audit
Collect only data required for roleplay administration. Do not request real-world home addresses, government IDs, personal medical records, or other unnecessary sensitive data. Audit security-sensitive changes with actor, action, target, timestamp, and safe metadata. Never record passwords, raw tokens, or secret values.


## Initial administrator bootstrap

The repository includes a one-time CLI bootstrap script. It does not create public registration or expose an administrator setup page.

1. Configure the database connection and a strong `JWT_ACCESS_SECRET` in the API environment.
2. Install dependencies and generate the Prisma client.
3. Apply the reviewed development migration and run `pnpm --filter @pmc-ocs/api db:seed`.
4. Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 16 characters), and `BOOTSTRAP_ADMIN_DISPLAY_NAME` only in the secure process environment.
5. Run `pnpm --filter @pmc-ocs/api bootstrap:admin` once.
6. Remove the bootstrap password from the process environment immediately after success.

The script refuses to run if an active super administrator already exists or if the email is already registered. Do not put bootstrap credentials in source control, issue trackers, chat messages, or committed environment files.
