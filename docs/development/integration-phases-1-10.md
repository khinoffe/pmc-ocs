# Integrated Validation — Phases 1–10

## Integration baseline
- Integration branch: `integration/phases-1-10`
- Source baseline: `phase/10-logistics-management`
- Scope: foundation, authentication, admissions, personnel, screening and selection, academics, grading, cadet management, department administration, and logistics.
- This branch is a validation workspace. It does not merge or close the existing draft phase pull requests.

## Automated checks
The repository quality workflow is expected to:
1. Install workspace dependencies.
2. Generate and validate the Prisma client/schema.
3. Apply all checked-in migrations to a clean PostgreSQL database.
4. Seed roles, permissions, and organizational units.
5. Run shared-contract typechecking and API unit tests.
6. Build and start the API, run recruitment integration tests, and build the web application.

## Integration acceptance checks still requiring explicit coverage
- Candidate lifecycle across application, screening, exam, selection, and cadet registration.
- Academic subject and instructor assignment against eligible candidates/cadets.
- Grade recording, candidate ownership, and role-based authorization.
- Department head assignment and personnel transfer/deactivation constraints.
- Logistics receive, issue, return, stock bounds, and movement audit.
- Authorization checks for every staff role and candidate self-service access.

## Acceptance rule
A green quality workflow is necessary but not sufficient for full end-to-end acceptance. Any missing scenario above must be tested before the phases are marked fully integrated.
