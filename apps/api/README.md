# API Application

The NestJS API will own business rules, authorization, persistence, and integrations.

Planned foundation:
- NestJS and TypeScript
- PostgreSQL through Prisma
- Versioned REST endpoints under `/api/v1`
- Swagger/OpenAPI documentation
- Zod or class-validator-based request validation (choose one convention before implementation)
- Structured logging and centralized error handling

All sensitive authorization checks must run server-side. The API is not bootstrapped in Phase 1.
