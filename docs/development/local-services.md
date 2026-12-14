# Local Development Services

## PostgreSQL
Start the local database using Docker Compose:

```bash
docker compose up -d postgres
```

Local-only connection string:

```text
postgresql://postgres:postgres@localhost:5432/pmc_ocs
```

These credentials are for local development only. Replace them in shared, staging, and production environments.

## Web and API
Install dependencies with `pnpm install`. Run the web app using `pnpm dev:web` and the API using `pnpm dev:api`.

- Web: http://localhost:3000
- API health: http://localhost:4000/api/v1/health

The API health endpoint confirms process availability only; it does not yet verify database connectivity.
