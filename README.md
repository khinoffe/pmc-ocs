# PMC | Officer Candidate School Management System

A web-based management platform concept for a Roblox military roleplay Officer Candidate School (OCS). This repository contains the software foundation and technical documentation.

> **Unofficial project notice:** This is a community/roleplay software project. It is not an official Philippine government, Armed Forces of the Philippines, or Philippine Marine Corps system unless separately authorized by the relevant organization.

## Project goals
- Public information and recruitment website.
- Applicant screening, examinations, interviews, and selection workflow.
- Cadet registration and downloadable Certificate of Registration (COR).
- Six-phase training, class scheduling, attendance, assessments, and grading.
- Restricted disciplinary case workflow with review and appeal history.
- Role-aware dashboards, notifications, reporting, and audit trails.

## Technology baseline
- TypeScript
- Web: Next.js (App Router), React, Tailwind CSS, shadcn/ui
- API: NestJS, Node.js
- Data: PostgreSQL, Prisma
- Monorepo: pnpm workspaces
- Shared validation/types: Zod

## Repository layout
```text
apps/
  web/                 Next.js web application
  api/                 NestJS API application
packages/
  shared/              Shared types, schemas, and constants
  config/              Shared tooling configuration
database/
  schema/              Database design documentation
  migrations/          Database migration notes
docs/
  architecture/        Architecture decisions and diagrams
  requirements/        Requirements and policy assumptions
  development/         Setup and contribution guidance
infrastructure/        Deployment and operations notes
```

## Development status
**Phase 1 – System Foundation and Architecture:** repository scaffold and architecture baseline.

Authentication, business workflows, and production integrations are intentionally deferred to later phases.

## Local prerequisites
- Node.js 22 LTS
- pnpm 10
- PostgreSQL 16+ (needed when database integration is introduced)

## Initial setup
```bash
corepack enable
pnpm install
```

Individual application scripts will be added as each app is bootstrapped.

## Important implementation principles
1. Use Roblox User ID as the stable platform identifier; usernames can change.
2. Collect only information needed for the roleplay workflow. Do not collect real-world sensitive personal data.
3. Enforce permissions on the server/API, not only by hiding UI controls.
4. Keep examination timing and scoring decisions server-controlled.
5. Preserve audit history for important admissions, registration, grading, and disciplinary decisions.
6. Treat allegations as unproven until the authorized review process is complete.
7. Do not claim that browser fullscreen or tab-switch detection can prevent cheating completely.
8. Organization-specific rules, curriculum, grades, and admission standards require approval from authorized leadership.

See [Architecture Overview](docs/architecture/overview.md) and [Phase 1 Scope](docs/development/phase-1.md).
