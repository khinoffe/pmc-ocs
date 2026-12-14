# Phase 1 – System Foundation and Architecture

## Objective
Establish a maintainable repository, technical architecture, development conventions, and initial shared contracts before implementing user-facing workflows.

## Scope
- [x] Create repository documentation and baseline structure.
- [x] Establish pnpm workspace layout.
- [x] Establish TypeScript compiler baseline.
- [x] Document system architecture and module boundaries.
- [x] Record foundational architecture decisions.
- [x] Add initial shared application status contract.
- [ ] Bootstrap Next.js web application.
- [ ] Bootstrap NestJS API application.
- [ ] Add Prisma and initial PostgreSQL schema.
- [ ] Add linting, formatting, and CI checks.
- [ ] Verify clean local installation and build.

## Exit criteria
Phase 1 is complete when:
1. Workspace installs cleanly using the documented Node.js and pnpm versions.
2. Web and API applications compile.
3. Database schema validates and migrations can be applied in a development database.
4. Shared package can be imported by both applications.
5. CI runs formatting, type checks, and build checks.
6. Architecture and setup instructions match the implemented repository.

## Out of scope
Authentication, live admission workflows, exam delivery, training operations, grading, attendance, discipline, and production deployment belong to later phases.
