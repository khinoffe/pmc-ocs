# Architecture Decision Records

## ADR-001: Modular monolith for the initial release
**Status:** Accepted

**Decision:** Build one Next.js frontend and one NestJS API with modular boundaries rather than starting with microservices.

**Reason:** This reduces infrastructure and operational complexity while the product requirements and user volume are still evolving.

## ADR-002: TypeScript across the application
**Status:** Accepted

**Decision:** Use TypeScript for frontend, backend, and shared contracts.

**Reason:** Shared types and strict compiler checks reduce mismatches between UI and API.

## ADR-003: PostgreSQL with Prisma
**Status:** Accepted

**Decision:** Use PostgreSQL as the relational database and Prisma for schema management and migrations.

**Reason:** The admissions, training, attendance, grading, and audit workflows have relational data and transaction requirements.

## ADR-004: Roblox User ID as stable external identifier
**Status:** Accepted

**Decision:** Store Roblox User ID as the stable platform identifier and username as a mutable display value.

**Reason:** Usernames may change. Any verification method or API integration must be approved and documented before being relied upon.

## ADR-005: Privacy-minimizing roleplay records
**Status:** Accepted

**Decision:** Do not request real-world legal name, home address, personal phone number, date of birth, or medical records for ordinary roleplay workflows.

**Reason:** The service should process only information necessary for its intended roleplay function.

## ADR-006: Official policy remains configurable
**Status:** Accepted

**Decision:** Do not hardcode unapproved admission criteria, curriculum, grading weights, or progression thresholds.

**Reason:** Those rules must be supplied and approved by authorized organization leadership.
