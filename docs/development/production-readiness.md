# Production readiness (Batch 16)

Checked 2026-12-24 by reading the repository and Render settings. Nothing in production was changed.

## Current state
- Production API `pmc-ocs-api` deploys branch `phase/12-notifications`; its live commit is `e137400` (2026-12-20).
- Staging is 168 commits ahead of it. Auto-deploy is off.
- The production start command runs `db:migrate:deploy` first, so **deploying the API also migrates the production database**.

## Migrations that one deploy would apply (9)
| Migration | Effect |
|---|---|
| 20261220150000_phase14_degree_progression_cor | New degree, enrollment and COR tables |
| 20261220170000_attendance_performance | New attendance tables |
| 20261221100000_discipline_hearings | Discipline hearings |
| 20261221120000_graduation_commissioning | Graduation and commissioning tables |
| 20261221130000_alumni_management | Alumni table |
| 20261223120000_sessions_invitations_email | Includes replacing the unique rule on subject codes (per phase instead of global) |
| 20261224090000_exam_result_release | New column with a default |
| 20261224100000_position_identity | New position fields |
| 20261224140000_office_handoffs | New handoff tables |

A text search found no table or column drops and no row deletions. The only drop is the old subject-code index.

## Needed besides the code
- **Seed** (`db:seed`): roles, permissions, offices, ranks, positions and degree programs. It changes permissions (removes grade and attendance reading from the registrar) and retires old departments and faculty positions.
- **Web to API:** the production web service needs the same `/api/*` rewrite to its API that staging uses, or sign-in cookies will not be kept.
- **API variables:** present are DATABASE_URL, JWT_ACCESS_SECRET, WEB_ORIGIN and the four GMAIL_ names (values not checked). NODE_ENV is not listed; confirm it is `production` so cookies are marked Secure.
- **Which web service is live:** confirm between `pmc-ocs-web-global` and `pmc-ocs-web`.
- Confirm the production subject catalog after deploying.

## Order, each step needing approval
1. Take a Neon snapshot or branch of production.
2. Rehearse: run the migrations and seed on a copy of production data.
3. Point the production services at the release branch.
4. Deploy the API (migrates), run the seed, deploy the web.
5. Check health, sign-in, one page per role, and one test email (inbox placement must be checked by a person).

## Rollback
Redeploying `e137400` restores the old code. Migrations are not reversed by that; restore the database from the step 1 copy if needed, which loses anything written after it.

## Open before release
- Click through real workflows with data on staging.
- Real phone check.
