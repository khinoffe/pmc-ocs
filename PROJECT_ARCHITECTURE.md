# Project architecture

Detail lives in `docs/architecture/`, `docs/security/` and `docs/database/`. This is the short map.

- **Web** (`apps/web`): Next.js App Router, static export, React, TypeScript. Portal layouts render `PortalGate`, which confirms the session and renders the shared `PortalNav`.
- **API** (`apps/api`): NestJS with Prisma. `JwtAuthGuard` and `PermissionGuard` enforce access on the server.
- **Database:** Neon PostgreSQL. Migrations in `apps/api/prisma/migrations`. The staging build does not run them; they are applied to the staging branch and recorded in `_prisma_migrations`.
- **Seeds:** `database/seeds` (roles, permissions, offices, ranks, positions, phases).
- **Email:** Gmail API through `MailerService`; outcomes in `email_logs` (no message bodies).
- **Hosting:** Render. Staging web is a static site that rewrites `/api/*` to the staging API, so cookies stay same-site.
- **Offices and page access:** `apps/web/src/lib/offices.ts`.
