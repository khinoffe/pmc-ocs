# Architecture Overview

## 1. Architecture style
Start with a **modular monolith**: one web app, one API application, and one PostgreSQL database, with clear module boundaries. This keeps deployment and development manageable while allowing modules to be separated later if scale and operational needs justify it.

## 2. High-level topology
```mermaid
flowchart LR
  Visitor[Public visitor / applicant / cadet / staff] --> WEB[Next.js Web App]
  WEB --> API[NestJS API]
  API --> DB[(PostgreSQL)]
  API --> JOBS[Background jobs - later phase]
  JOBS --> MAIL[Email provider - later phase]
  API -. approved integration .-> DISCORD[Discord bot / OAuth - later phase]
```

## 3. Application responsibilities
- **Web:** responsive user interface, public pages, role-aware navigation, accessible forms, dashboards.
- **API:** authentication, authorization, workflow rules, validation, audit events, integrations, reporting endpoints.
- **Database:** durable records and relationships; migrations managed through Prisma.
- **Shared package:** stable cross-app TypeScript contracts and validation schemas.
- **Config package:** shared linting, formatting, and TypeScript conventions as the project grows.

## 4. Proposed API module boundaries
1. Identity and access
2. Public content
3. Recruitment and applications
4. Applicant screening and examination
5. Interviews and selection board
6. Cadet registry and COR
7. Training batches, phases, subjects, and sessions
8. Attendance
9. Assessments and question bank
10. Gradebook and evaluation
11. Disciplinary cases
12. Notifications
13. Reports and analytics
14. Audit and platform settings

## 5. Data principles
- Roblox User ID is the stable external identity key; Roblox usernames are mutable display attributes.
- Use internal database IDs for application records and a separately generated Cadet ID after admission.
- Store timestamps in UTC and render in the user's configured timezone.
- Use explicit status enums and validated state transitions.
- Preserve historical snapshots for issued COR documents and finalized decisions.
- Avoid collecting real-world sensitive personal information that is not necessary for the roleplay service.

## 6. Security boundaries
- Enforce role and record-level access in the API.
- Apply least privilege: instructors access only assigned subjects and candidates; disciplinary records are separately restricted.
- Hash passwords using Argon2id when authentication is implemented.
- Use secure, HTTP-only session cookies, CSRF protection, rate limiting, and input validation.
- Keep secrets out of Git; use environment variables and managed secret storage.
- Log important administrative actions without writing passwords, tokens, or unnecessary personal data to logs.

## 7. Integrations
Discord classroom links and bot-assisted attendance are optional future integrations. A Discord join event alone must not automatically become official attendance. Any bot must use approved permissions and retain an auditable source for attendance decisions.

## 8. Examination integrity
The server owns exam start/end times, autosave acceptance, and auto-submission. Randomized forms must be persisted so the exact questions and options presented can be reviewed. Browser fullscreen and tab-switch signals can be logged as evidence, but cannot guarantee prevention of cheating.

## 9. Deployment environments
Maintain separate development, staging, and production environments. Use managed PostgreSQL, HTTPS, automated backups, migration review, and a documented recovery procedure before production release.
