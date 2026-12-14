# Development Setup

## Requirements
- Node.js 22 LTS
- pnpm 10 (via Corepack)
- Git
- PostgreSQL 16+ when database work begins

## Install
```bash
corepack enable
pnpm install
```

## Environment files
Copy the relevant `.env.example` when an application environment template is added. Never commit real credentials, API keys, database URLs, session secrets, or OAuth tokens.

## Branching
- `main`: stable integration branch.
- `phase/1-foundation`: Phase 1 implementation branch.
- Use focused feature branches for substantial changes.
- Prefer pull requests and review before merging to `main`.

## Commit convention
Use concise imperative messages, for example:
- `chore: establish workspace foundation`
- `docs: document architecture decisions`
- `feat(web): add public landing page`
