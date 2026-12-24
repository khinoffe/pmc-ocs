# API Application

The NestJS API scaffold is in place.

## Stack
- NestJS and TypeScript
- Versioned REST prefix: `/api/v1`
- Global request validation
- PostgreSQL access planned through Prisma

## Run locally
From the repository root:

```bash
pnpm install
pnpm dev:api
```

Health check: http://localhost:4000/api/v1/health

The health endpoint reports API process status only. Database connectivity, authentication, authorization, and business modules will be added in later phases.
