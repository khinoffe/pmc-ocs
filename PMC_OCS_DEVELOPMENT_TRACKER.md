# PMC | Officer Candidate School — Development Tracker

**Repository:** `https://github.com/khinoffe/pmc-ocs`  
**Confirmed Authoritative Branch:** `main`  
**Verified `main` Commit Hash:** `4b7eb101efbe66ba3e1945f9883ca4f0edc13974`  
**Staging Branch (Reference Only — Not Merged):** `staging/phase-20-neon` (`e9feeeac37a75ffc3c90246d4d2566a60bdbe42f`)  
**Last Updated:** 2026-12-25  

---

## 1. Current Development Stage

- **Stage 1 — Repository Inspection and Baseline Audit:** **COMPLETED** (Read-only baseline inspection finished; tracker created).
- **Stage 2 — Main Branch Reconciliation and Security Hardening:** **COMPLETED** (`main` verified as authoritative baseline; non-destructive branch reconciliation audited; security hardening A–G implemented in `apps/api` with zero database migrations or breaking auth changes; automated security unit tests + workspace compile/lint executed and recorded).
- **Stage 3 — Frontend Architecture and UI Consistency:** **COMPLETED** (Centralized typed API client with coalesced 401 refresh & session-expiry pub/sub; 43 duplicated `NEXT_PUBLIC_API_URL` declarations replaced across all pages/components; 34 internal anchors migrated to Next.js `<Link>`; 34 legacy presentation inline styles replaced with semantic design-system classes; `globals.css` consolidated with zero non-reduced-motion `!important` overrides; `packages/shared` expanded with reusable cross-app DTOs; 11 shared components reviewed/improved; featured Bento `.is-error` contrast defect caught & fixed during live Playwright browser verification; all unit tests, typechecks, production build, and live desktop/mobile/reduced-motion checks passed).
- **Stage 4 — Institutional Dashboards and Role-Based Access Control:** **COMPLETED** (Exact 22 official organizational positions encoded with strict 5-layer separation across account identity, system role, official position, office assignment, and individual permissions; all 7 standardized institutional Bento dashboards implemented—School Command, OPAA, OTAA, ODPA, Applicant, Cadet, and verified-graduation-gated Graduate / Alumni—with personal staff desks embedded inside OPAA/OTAA/ODPA rather than an 8th dashboard; backend-enforced RBAC guards, OIC delegation, staff appointment approvals, command directives, audit feed, curriculum governance guardrail, confidential discipline evidence clearance, and zero-dependency PDF/Excel report exports implemented with zero destructive DB changes; permission-aware expandable/collapsible navigation, breadcrumbs, notification badges, dashboard switcher, real logout, and mobile bottom bar verified live across all 7 dashboards + unauthorized direct URL blocking; mobile header truncation & compact bottom nav labels fixed and re-verified in Round 2; stopped after Stage 4).
- **Stage 5 — Staff Appointment, Invitation, Onboarding, and Personnel Lifecycle Management:** **COMPLETED**
  - [x] Initial inspection of Stage 4 appointment/approval, auth, personnel, Gmail OAuth mailer, notifications, Prisma schema (zero destructive migration required), and RBAC modules.
  - [x] Canonical Stage 5 appointment statuses (12 states), personnel lifecycle statuses (7 states), Gmail validation, 22-position/office compatibility, and reappointment permission-revocation preservation (`packages/shared/src/staff-lifecycle.ts` + CommonJS-safe `apps/api/src/auth/security/staff-lifecycle.ts`).
  - [x] Gmail invitation delivery queue, bounded transient retry policy, duplicate-send suppression, and branded PMC OCS staff appointment invitation email template reusing existing `MailerService` + `EmailLog` (`apps/api/src/mail/email-delivery.ts`, `apps/api/src/mail/mailer.service.ts`).
  - [x] Backend-enforced appointment initiation (4 School Command positions), Commandant/OIC approval & rejection/revocation with required reasons, `POST /auth/staff-invitations/validate`, new-account onboarding, password-verified existing-account linking (anti-takeover), and atomic personnel activation (`apps/api/src/command/*`, `apps/api/src/auth/*`).
  - [x] Upgraded Personnel Directory & Lifecycle APIs (search, office/position/appointment/personnel filters, sorting, pagination, full profile endpoint, appointment history, permission overview, audit history, and 7-status audited lifecycle management with immediate session/permission restriction and zero record deletion).
  - [x] Frontend institutional UX across School Command Appointment Management/Approval Center (`/staff/command`), Staff Onboarding (`/invite/accept`), Personnel Directory/Profile/Status Management (`/staff/personnel`), and Email Delivery Log (`/staff/email`).
  - [x] Comprehensive Stage 5 unit tests (42/42 passing across 6 standalone suites), strict TypeScript/lint/production build, and live desktop/mobile/reduced-motion Playwright verification (mobile horizontal overflow on `/staff/command#appointments` caught and fixed to `375 <= 390`).

---

## 2. Stage 2 — Branch Verification & Reconciliation (`main` Authoritative Baseline)

### Verified Remote Branch State (`https://github.com/khinoffe/pmc-ocs.git`)
- **`HEAD` / `origin/main`:** `4b7eb101efbe66ba3e1945f9883ca4f0edc13974` (**4 commits ahead, 0 commits behind** `origin/staging/phase-20-neon`).
- **`origin/staging/phase-20-neon`:** `e9feeeac37a75ffc3c90246d4d2566a60bdbe42f` (exact merge-base with `main`; `main` is a clean fast-forward descendant of `staging/phase-20-neon` — no destructive Git operations or staging merge required).
- **Backup Branches Preserved Untouched:**
  - `backup/pre-transfer-main-20261225` (`23097f3`)
  - `backup/pre-transfer-staging-phase-20-20261225` (`e9feeea`)

### Branch Comparison: `main` (`4b7eb10`) vs `staging/phase-20-neon` (`e9feeea`)
The 4 commits on `main` above `staging/phase-20-neon` (`22ae858`, `db12e95`, `2af8d5a`, `4b7eb10`, 29 files changed) already incorporate:
- Unified hamburger navigation (`MenuIcon`, `PublicMenu`, `PortalNav`), 12-column Bento dashboards (`/staff`, `/staff/command`, `/candidate`, `bento.tsx`, `dashboard-tiles.ts`), and `SlidingPill` segmented controls (`sliding-pill.tsx`).
- `pnpm-workspace.yaml` `allowBuilds` updates and `pnpm-lock.yaml` sync.
- Sandbox preview artifacts (`bun.lock`, `apps/web/src/lib/dev-preview.ts`).

### Workspace vs `origin/main` (`4b7eb10`) Comparison (Pre-Stage 2)
- **`apps/api/`:** **100% byte-for-byte identical** to `origin/main` (`4b7eb10`) prior to Stage 2 security edits.
- **`apps/web/` & root differences present in local sandbox (preserved untouched in Stage 2):**
  - 43 Next.js 15 Server Component `page.tsx` → `page-client.tsx` wrappers (preventing Next.js 15 `params`/`searchParams` sync dynamic API dev errors).
  - `PMC_OCS_DEVELOPMENT_TRACKER.md`.
  - Auto-generated `apps/web/next-env.d.ts` and `apps/web/tsconfig.json`.
  - Missing `pnpm-lock.yaml` in local sandbox (re-sync via `pnpm install` when syncing to GitHub).
- **Git Push Boundary:** Local AI Studio workspace (`/app/applet`) does not contain a `.git` directory or GitHub push credentials. No force-push, reset, overwrite, branch deletion, or automatic merge was performed. Changes in this workspace must be synced/committed to `main` via GitHub export or PR/patch after owner review.

---

## 3. Completed Tasks

### Stage 1 (Preserved)
- [x] Verified remote GitHub branch state and audited complete monorepo structure (`apps/web`, `apps/api`, `packages/shared`, `database/seeds`, `docs`, `infrastructure`, `.github/workflows`).
- [x] Audited Next.js 15 / React 19 frontend, NestJS 11 backend, Prisma 6.6.0 schema (59 models, 28 enums, 21 migrations), authentication/RBAC, Gmail REST OAuth2 integration, and Render/CI configuration.
- [x] Created `PMC_OCS_DEVELOPMENT_TRACKER.md`.

### Stage 2 (New)
- [x] Verified `main` (`4b7eb101efbe66ba3e1945f9883ca4f0edc13974`) as authoritative branch and audited diffs against `staging/phase-20-neon` (`e9feeea`) and local workspace.
- [x] **A. Helmet Security Headers:** Installed `helmet@^9.0.0`, created `apps/api/src/auth/security/helmet-config.ts`, and wired into `apps/api/src/main.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, API CSP `default-src 'none'; frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-site`, `Referrer-Policy: no-referrer`, `X-Powered-By` stripped, and 1-year `HSTS` with `includeSubDomains` in production/Render/HTTPS).
- [x] **B. Render Trust Proxy & Proxy-Aware Rate Limiting:** Created `apps/api/src/auth/security/proxy.ts` and `apps/api/src/auth/guards/proxy-throttler.guard.ts`; configured Express `trust proxy` (`1` hop default on Render/production/HTTPS, clamped `TRUST_PROXY` overrides, never unbounded `true`) and switched global `APP_GUARD` in `apps/api/src/app.module.ts` to `ProxyThrottlerGuard`.
- [x] **C. Authentication Error Normalization:** Normalized all failed `AuthService.login()` responses (missing account, inactive/unverified/suspended account, wrong password) to identical `401 Unauthorized` (`"Invalid credentials."`) and added dummy Argon2id verification (`DUMMY_PASSWORD_HASH`) to equalize timing.
- [x] **D. Refresh-Token Replay Protection & Session Family Revocation:** Upgraded `AuthService.refresh()` using the **existing `Session.replacedBy` column (zero DB migrations)** to create linked rotation rows atomically inside `$transaction`. Replaying any previously rotated refresh token triggers `collectSessionFamilyIds()` to revoke only that compromised session lineage (preserving unrelated device sessions) and records an `AUTH_REFRESH_REUSE_DETECTED` `AuditEvent`.
- [x] **E. Account-Level Login Attempt Protection:** Added `LoginAttemptGuard` (`apps/api/src/auth/security/login-guard.ts`) using bounded dual-key progressive cooldowns: `identifier + ip` triggers 30s→60s→120s→300s cooldown after 5 failures in 15 min without blocking other IPs; distributed `identifier`-only threshold (15 failures in 15 min) applies bounded temporary cooldown (60s→120s→300s max, never permanent DoS lockout); bounded map size (`maxEntries = 10_000`) prevents memory exhaustion.
- [x] **F. CSRF & Origin Validation:** Added `apps/api/src/auth/security/origin-validation.ts` and wired middleware into `apps/api/src/main.ts`. Validates `Origin`/`Referer` against normalized `WEB_ORIGIN` allowlist (supporting single or comma-separated origins) on mutating requests (`POST`/`PUT`/`PATCH`/`DELETE`), rejects `Origin: null`, cross-origin, and headerless cookie-authenticated mutations in production, while preserving explicit `Authorization: Bearer` calls, Render cross-subdomain `WEB_ORIGIN` CORS, and non-production headless Node CI tests.
- [x] **G. Secure Cookie Verification & Hardening:** Centralized cookie options in `apps/api/src/auth/security/cookies.ts` and wired into `AuthController`. Enforces `httpOnly: true`, `sameSite: "lax"` (configurable via `COOKIE_SAME_SITE`; `"none"` forces `secure: true`), `secure: true` when `NODE_ENV === "production"`, `RENDER === "true"`, `COOKIE_SECURE === "true"`, or `WEB_ORIGIN` uses `https://` (closing the unconfirmed `NODE_ENV` gap on Render), scoped paths (`/api/v1` for 15m access cookie, `/api/v1/auth` for 30d refresh cookie), clean `clearCookie` options without `maxAge`, and automatic cookie clearing on failed `/auth/refresh`.
- [x] Added unit tests in `apps/api/test/security-hardening.test.ts` (executed and passing locally) and `apps/api/test/auth.service.test.ts` (ready for CI/NestJS test runner).
- [x] Executed `bun test`, strict `tsc --noEmit` on security modules, `bun audit`, `compile_applet`, and `lint_applet`.

### Stage 3 (New)
- [x] **1. Centralized Typed API Client (`apps/web/src/lib/api.ts`):** Created centralized API base URL configuration (`API_BASE_URL` / `API`), typed `ApiError` & `formatApiError`, `credentials: "include"` cookie transport, single-flight coalesced `401` refresh (`refreshAuthSession`) with safe single retry and no-loop exclusion on `/auth/login`, `/auth/refresh`, `/auth/logout`, session expiration listener registry (`onSessionExpired`), JSON & `FormData` upload (`apiUpload`) & binary download (`apiBlob`) helpers, and zero backend secret exposure. Migrated all 43 duplicated `NEXT_PUBLIC_API_URL` declarations (only `apps/web/src/lib/api.ts` references `NEXT_PUBLIC_API_URL` now) plus `lib/session.ts`, `lib/download.ts`, `lib/offices.ts`.
- [x] **2. Internal Navigation (`next/link`):** Replaced all 34 internal `<a href="/...">` anchors with Next.js `<Link>` across public, auth, candidate, staff, and shared components while preserving in-page `#about`, development preview URLs (`verificationUrl`, `resetUrl`), external URL fallbacks (`notifications`, `staff/search`), and programmatic blob downloads.
- [x] **3. UI Style Consistency:** Replaced all 34 legacy presentation inline `style={{...}}` blocks across pages and `catalog-assign.tsx` with semantic design-system utility classes (`.stack-gap-*`, `.card-stack-item`, `.inline-toolbar*`, `.form-span-full`, `.toolbar-grow`, `.btn-auto`, `.input-compact`, `.pre-wrap`, `.table-row-clickable`, `.table-row-selected`, `.clearance-row`), retaining only the 2 runtime `ResizeObserver` geometry transforms in `sliding-pill.tsx` and `portal-nav.tsx`. Preserved Ceremonial Navy, Maroon, Antique Gold, Warm Ivory, Manrope/Inter typography, crests/assets, and animations.
- [x] **4. CSS Modernization (`apps/web/src/app/globals.css`):** Consolidated redundant historical CSS layers (removed obsolete Phase 1 green `:root` tokens and duplicate `body`/heading/module overrides), eliminated all 6 non-reduced-motion `!important` declarations via proper selector specificity and cascade ordering, merged the 2 duplicate `@media (prefers-reduced-motion: reduce)` blocks into a single authoritative bottom block, styled previously unstyled legacy `.dashboard-grid`/`.dashboard-card`/`.panel-card`/`.panel-heading` classes in Warm Ivory + Antique Gold, fixed featured Bento `.bento-tile--featured.is-error` contrast defect, and added `data-scroll-behavior="smooth"` to `apps/web/src/app/layout.tsx`.
- [x] **5. Shared Types (`packages/shared/src/index.ts`):** Added cross-app DTOs and constants (`OFFICE_CODES`, `OfficeCode`, `OFFICE_NAMES`, `ATTENDANCE_STATUSES`, `AttendanceStatus`, `StaffInvitationDelivery`, `RoleSummary`, `AuthUserProfile`, `LoginUserSummary`, `LoginResponse`, `RefreshResponse`, `ApiErrorPayload`, `PublicRecruitmentCycle`, `PublicAnnouncement`, `NotificationItem`) with zero circular dependencies and no backend-sensitive fields.
- [x] **6. Component Consistency (11 Shared Components Reviewed):** Improved `bento.tsx` (`apiGet`), `staff-invite.tsx` (`apiPost`, `formatApiError`, `StaffInvitationDelivery`), `portal-gate.tsx` (`onSessionExpired` subscription + `next/link`), `public-shell.tsx` (`next/link`), `sliding-pill.tsx` (`prefers-reduced-motion` guard on `scrollIntoView`), and `catalog-assign.tsx` (semantic classes); verified `brand.tsx`, `portal-nav.tsx`, `public-menu.tsx`, `motion-provider.tsx`, `session-context.tsx`, and `menu-icon.tsx` cleanly preserve existing architecture.
- [x] **7. Automated & Live Browser Verification:** Added `apps/web/test/api-client.test.ts` (7/7 passing); executed full unit test suite (30/30 passing across API & Web), `@pmc-ocs/shared` + `@pmc-ocs/web` typechecks (`lint_applet`), Next.js 15 production build (`compile_applet`), and 2 rounds of live Playwright CLI verification (desktop `1440x900`, mobile `390x844`, and `prefers-reduced-motion: reduce`).

### Stage 4 (New)
- [x] **1. Exact 22 Official Organizational Positions & 5-Layer Separation:** Defined canonical 22 official positions (4 School Command, 6 OPAA, 6 OTAA, 6 ODPA) matching `database/seeds/seed.ts` 1-for-1 in `packages/shared/src/institutional.ts` and CommonJS-safe `apps/api/src/auth/security/institutional-rbac.ts` (parity verified by unit test). Strictly separated account identity, system role, official organizational position, office assignment, and individual permissions. Enforced 22-position whitelist in `PersonnelService.createPosition`.
- [x] **2. Seven Standardized Institutional Dashboards (Zero 8th Staff Dashboard):** Implemented and modernized all 7 Bento dashboards preserving Ceremonial Navy, Maroon, Antique Gold, Warm Ivory, Manrope/Inter typography, crests, and reduced-motion support:
  1. **School Command (`/staff/command`):** Institutional oversight across OPAA/OTAA/ODPA, 22-position charter, Approval Center & Staff Appointments (School Commandant or active OIC only), Command Directives, Deputy School Commandant OIC Delegation, Audit & Accountability log, and PDF + Excel report exports.
  2. **OPAA (`/staff/opaa`):** Office Operations Bento + `SlidingPill` embedded **My OPAA Staff Desk** (pending applications, verifications, handoffs).
  3. **OTAA (`/staff/otaa`):** Academic Operations Bento + Curriculum Governance guardrail notice + `SlidingPill` embedded **My OTAA Staff Desk** (sessions, assessments, handoffs).
  4. **ODPA (`/staff/odpa`):** Accountability Bento + Confidential Clearance guardrail notice + `SlidingPill` embedded **My ODPA Staff Desk** (assigned investigations, hearings, handoffs).
  5. **Applicant (`/applicant`):** 5-step admission stage stepper + stage-filtered unlocks (`FOR_EXAMINATION`, results, real browser Microphone Check, final application).
  6. **Cadet (`/cadet`):** Strict personal-record-isolated Cadet Command Deck (subjects, sessions, released grades, COR, attendance, INC/drop/document request guidance).
  7. **Graduate / Alumni (`/graduate`):** Strictly gated by verified graduation record; displays graduation credentials, post-graduation degree/faculty pathways, and alumni directory/events.
  - Added shared `/settings` (displaying the 5 separated authorization layers) and `/help` (institutional support routing) pages so zero sidebar links 404.
- [x] **3. Backend-Enforced RBAC, OIC Delegation, Governance & Report Exporters (`apps/api`):**
  - Added `InstitutionalAccessService`, upgraded `PermissionGuard`, and added decorators (`@RequireDashboard`, `@RequirePositions`, `@RequireOffice`, `@RequireCurriculumApproval`, `@RequireConfidentialDiscipline`, `@RequireVerifiedGraduate`).
  - Upgraded `AuthService` (`login()` returns `defaultDashboard` & `dashboards`; `getProfile()` returns full 5-layer institutional context while preserving legacy fields).
  - Upgraded `CommandController` & `CommandService` with `GET/POST/PATCH /command/directives`, `GET/POST /command/appointments`, `POST /command/appointments/:id/decide`, `GET/POST/DELETE /command/oic-delegation` (School Commandant → `DEPUTY_SCHOOL_COMMANDANT` only), `GET/PUT /command/permissions/:userId`, `GET /command/audit`, and `GET /command/reports/export?format=pdf|excel` (`report-export.ts` — zero-dependency PDF 1.4 + formula-injection-safe Excel XML).
  - Added `DashboardsModule` (`GET /dashboards/opaa`, `/otaa`, `/odpa`, `/applicant`, `/cadet`, `/graduate`) with real Prisma queries and zero fabricated statistics.
  - Added `@RequireCurriculumApproval()` to `AcademicsController` curriculum creation mutations and `@RequireConfidentialDiscipline()` to `DisciplineController` confidential evidence downloads.
- [x] **4. Permission-Aware Navigation, Switching & Direct URL Protection (`apps/web`):** Upgraded `PortalNav`, `PortalGate`, `dashboard-nav.ts`, `session.ts`, `offices.ts`, `login/page-client.tsx`, and `globals.css` with exact 7-dashboard sidebar nav specs, multi-dashboard switcher chips, breadcrumbs + identity strip + `Acting OIC` header badge, unread notification badges, real Logout flow, expandable/collapsible desktop sidebar with icon tooltips, compact mobile bottom bar with sliding pill, and clean unauthorized direct-URL blocking.
- [x] **5. Verification & Visual Polish:** Added `apps/api/test/institutional-rbac.test.ts` (9 unit tests verifying exact 22 positions, shared/API parity, OIC delegation, curriculum/confidential/graduate guards, cadet isolation, and PDF/Excel generation — 36/36 total unit tests passing). Verified all 7 dashboards, Deputy OIC, blocked unauthorized routes, desktop sidebar collapse, mobile `390x844`, and `prefers-reduced-motion` via Playwright CLI across 2 rounds (caught and fixed mobile topbar brand overlap and mobile bottom bar label truncation in Round 2).

---

## 4. Pending Tasks

- [ ] **GitHub Sync & CI Run:** Commit/PR Stage 2, Stage 3, and Stage 4 changes onto `main` (excluding sandbox-only `apps/web/src/lib/dev-preview.ts` and updating `pnpm-lock.yaml` with `helmet@^9.0.0`), and run `.github/workflows/quality.yml` (`pnpm --filter @pmc-ocs/api typecheck`, `build`, `test:unit`, `test:integration` against PostgreSQL, plus `@pmc-ocs/web` build/typecheck).
- [ ] **Upstream Dependency Remediation (Pre-existing):** Review and schedule safe upgrades for `postcss` (2 moderate, 2 high advisories) and `zod` (1 high advisory in `@pmc-ocs/shared`) flagged by `bun audit`.
- [ ] **Feature Completions (Stage 5+):** Per-instructor grading scope, formal grade release workflow, global search coverage for handoffs/discipline, full 8-phase curriculum catalog (awaiting owner subject list), and live staging QA.
- [ ] **Infrastructure as Code & Staging QA:** Confirm Render service env vars (`NODE_ENV=production`, `WEB_ORIGIN`, `/api/*` rewrite, Neon `DIRECT_URL` vs pooled `DATABASE_URL`), verify live staging auth/session refresh/RBAC/OIC/exports/security headers/rate limiting, and verify Gmail inbox delivery.

---

## 5. Partially Implemented Tasks

- **API full NestJS/Prisma build & integration test execution:** Pure security, RBAC, governance, exporter, and web client unit tests executed and passed locally (`36/36`); NestJS/Prisma-coupled unit tests (17 files) and 11 Postgres integration tests require CI/local `pnpm install` + `prisma generate` + PostgreSQL.
- **Per-instructor grading scope, formal grade release workflow, global search coverage for handoffs/discipline, and full 8-phase curriculum catalog:** Deferred to Stage 5+ pending owner priorities and subject list.

---

## 6. Security Findings & Implemented Fixes (Stage 2 Summary)

| Area | Stage 1 / Stage 2 Finding | Implemented Fix | Schema / DB Impact |
|---|---|---|---|
| **A. Helmet Headers** | No Helmet middleware; `X-Powered-By: Express` exposed; missing CSP, `X-Frame-Options`, `X-Content-Type-Options`, `CORP`, `Referrer-Policy`, `HSTS`. | Installed `helmet@^9.0.0`, added `helmet-config.ts`, enabled `app.disable("x-powered-by")` + `createHelmetMiddleware()` in `main.ts`. | None |
| **B. Render Trust Proxy** | Express `trust proxy` unset; behind Render reverse proxy `ThrottlerGuard` could group all users under one proxy IP. | Added `proxy.ts` (`resolveTrustProxy`, `extractClientIp`) and `ProxyThrottlerGuard`; configured `app.set("trust proxy", resolveTrustProxy())` (defaults to `1` hop on Render/prod/HTTPS) and wired global `APP_GUARD`. | None |
| **C. Auth Error Normalization** | `AuthService.login()` returned `"Invalid credentials or inactive account"` for missing/inactive accounts vs `"Invalid credentials"` for wrong password, and skipped Argon2 work for missing accounts. | Unified all failure paths to `UnauthorizedException("Invalid credentials.")` + dummy `argon2.verify(DUMMY_PASSWORD_HASH, password)` timing equalization. | None |
| **D. Refresh-Token Replay** | `AuthService.refresh()` overwrote `Session.tokenHash` in place, destroying rotation lineage and preventing replay detection. | Reused existing `Session.replacedBy` column to create linked `Session` rows inside `$transaction`, atomically marking rotated rows `revokedAt` + `replacedBy: nextSession.id`. Replayed tokens trigger `collectSessionFamilyIds()` to revoke the compromised session family only and log `AUTH_REFRESH_REUSE_DETECTED`. | None (zero migration; uses existing `Session.replacedBy` & `Session.ipAddress`) |
| **E. Account-Level Protection** | Only IP-based `5 req/min` throttle on `/auth/login`; no per-account/pair progressive backoff. | Added bounded dual-key `LoginAttemptGuard` (`identifier+ip` 5-failure progressive 30s→300s cooldown; `identifier` 15-failure bounded 60s→300s cooldown; no permanent lockout). | None |
| **F. CSRF & Origin Validation** | Cookie-authenticated mutations relied solely on `SameSite=Lax` + CORS with no server-side Origin/Referer guard. | Added `origin-validation.ts` middleware in `main.ts` validating `Origin`/`Referer` against `WEB_ORIGIN` on mutating requests, blocking `Origin: null`, cross-origin, and headerless prod cookie mutations while preserving Bearer calls & non-prod CI tests. | None |
| **G. Secure Cookies** | `secure` depended strictly on `NODE_ENV === "production"` (unconfirmed on Render per `production-readiness.md`); `clearCookie` passed `maxAge: 0`; failed `/auth/refresh` did not clear cookies. | Centralized cookie builders in `cookies.ts` enabling `secure: true` on `NODE_ENV=production`, `RENDER=true`, `COOKIE_SECURE=true`, HTTPS `WEB_ORIGIN`, or `COOKIE_SAME_SITE=none`; omitted `maxAge` from `clearCookie`; cleared cookies on `/auth/refresh` error. | None |

---

## 7. Modified Files & Dependencies Changed

### Stage 1 Files (Preserved)
- `PMC_OCS_DEVELOPMENT_TRACKER.md` (created in Stage 1, updated in Stage 2)

### Stage 2 Created Files
- `apps/api/src/auth/security/proxy.ts`
- `apps/api/src/auth/security/helmet-config.ts`
- `apps/api/src/auth/security/origin-validation.ts`
- `apps/api/src/auth/security/login-guard.ts`
- `apps/api/src/auth/security/session-family.ts`
- `apps/api/src/auth/guards/proxy-throttler.guard.ts`
- `apps/api/test/security-hardening.test.ts`
- `apps/api/test/auth.service.test.ts`

### Stage 2 Modified Files
- `apps/api/package.json` (added `"helmet": "^9.0.0"` to `dependencies`)
- `package.json` (root sandbox dependency install added `"helmet": "^9.0.0"` so `helmet` resolves in sandbox tests)
- `apps/api/src/auth/security/cookies.ts` (expanded with hardened session/clear cookie builders while preserving `readCookie`)
- `apps/api/src/main.ts` (wired `trust proxy`, `x-powered-by` disable, Helmet middleware, multi-origin CORS builder, and Origin validation middleware)
- `apps/api/src/app.module.ts` (switched global `APP_GUARD` to `ProxyThrottlerGuard`)
- `apps/api/src/auth/auth.service.ts` (hardened `login()` and `refresh()` with error normalization, timing equalization, `LoginAttemptGuard`, session IP logging, and refresh-token replay family revocation)
- `apps/api/src/auth/auth.controller.ts` (switched to centralized cookie builders, forwarded client IP/user-agent, cleared cookies on failed `refresh()`)

### Stage 3 Created Files
- `apps/web/src/lib/api.ts` (centralized typed HTTP client with coalesced 401 refresh, session expiry events, JSON/multipart/blob helpers)
- `apps/web/test/api-client.test.ts` (7 unit tests covering URL normalization, error extraction, JSON/FormData headers, single-flight 401 refresh coalescing, session expiration signaling, `/auth/login` non-refresh guard, and binary blob refresh)

### Stage 3 Modified Files
- **Shared Contracts:** `packages/shared/src/index.ts`
- **Frontend Libs & Layout/CSS:** `apps/web/src/lib/session.ts`, `apps/web/src/lib/download.ts`, `apps/web/src/lib/offices.ts`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/globals.css`
- **Shared Components (6 updated; 11 reviewed):** `apps/web/src/components/bento.tsx`, `apps/web/src/components/staff-invite.tsx`, `apps/web/src/components/portal-gate.tsx`, `apps/web/src/components/public-shell.tsx`, `apps/web/src/components/sliding-pill.tsx`, `apps/web/src/components/catalog-assign.tsx`
- **Public & Auth Pages (15):** `apps/web/src/app/page-client.tsx`, `apps/web/src/app/login/page-client.tsx`, `apps/web/src/app/register/page-client.tsx`, `apps/web/src/app/forgot-password/page-client.tsx`, `apps/web/src/app/reset-password/page-client.tsx`, `apps/web/src/app/verify-email/page-client.tsx`, `apps/web/src/app/apply/page-client.tsx`, `apps/web/src/app/track/page-client.tsx`, `apps/web/src/app/invite/accept/page-client.tsx`, `apps/web/src/app/notifications/page-client.tsx`, `apps/web/src/app/announcements/page-client.tsx`, `apps/web/src/app/contact/page.tsx`, `apps/web/src/app/recruitment/page.tsx`, `apps/web/src/app/organization/page.tsx`, `apps/web/src/app/organization/[slug]/page.tsx`
- **Candidate Portal Pages (8):** `apps/web/src/app/candidate/page-client.tsx`, `apps/web/src/app/candidate/alumni/page-client.tsx`, `apps/web/src/app/candidate/attendance/page-client.tsx`, `apps/web/src/app/candidate/degree-applications/page-client.tsx`, `apps/web/src/app/candidate/discipline/page-client.tsx`, `apps/web/src/app/candidate/exams/page-client.tsx`, `apps/web/src/app/candidate/graduation/page-client.tsx`, `apps/web/src/app/candidate/transcript/page-client.tsx`
- **Staff Portal Pages (21):** `apps/web/src/app/staff/page-client.tsx`, `apps/web/src/app/staff/command/page-client.tsx`, `apps/web/src/app/staff/applications/page-client.tsx`, `apps/web/src/app/staff/recruitment/page-client.tsx`, `apps/web/src/app/staff/announcements/page-client.tsx`, `apps/web/src/app/staff/screening/page-client.tsx`, `apps/web/src/app/staff/degree-applications/page-client.tsx`, `apps/web/src/app/staff/degree-transcripts/page-client.tsx`, `apps/web/src/app/staff/personnel/page-client.tsx`, `apps/web/src/app/staff/departments/page-client.tsx`, `apps/web/src/app/staff/academics/page-client.tsx`, `apps/web/src/app/staff/grading/page-client.tsx`, `apps/web/src/app/staff/cadets/page-client.tsx`, `apps/web/src/app/staff/logistics/page-client.tsx`, `apps/web/src/app/staff/discipline/page-client.tsx`, `apps/web/src/app/staff/attendance/page-client.tsx`, `apps/web/src/app/staff/graduation/page-client.tsx`, `apps/web/src/app/staff/alumni/page-client.tsx`, `apps/web/src/app/staff/email/page-client.tsx`, `apps/web/src/app/staff/handoffs/page-client.tsx`, `apps/web/src/app/staff/search/page-client.tsx`

### Stage 4 Created Files
- **Shared Package:** `packages/shared/src/institutional.ts`
- **Backend RBAC, Dashboards & Report Exporters:**
  - `apps/api/src/auth/security/institutional-rbac.ts`
  - `apps/api/src/auth/decorators/institutional-auth.decorators.ts`
  - `apps/api/src/auth/institutional-access.service.ts`
  - `apps/api/src/command/report-export.ts`
  - `apps/api/src/dashboards/dashboards.service.ts`, `apps/api/src/dashboards/dashboards.controller.ts`, `apps/api/src/dashboards/dashboards.module.ts`
  - `apps/api/test/institutional-rbac.test.ts`
- **Frontend Navigation & Standardized Institutional Dashboards:**
  - `apps/web/src/lib/dashboard-nav.ts`
  - `apps/web/src/app/staff/opaa/page.tsx`, `apps/web/src/app/staff/opaa/page-client.tsx`
  - `apps/web/src/app/staff/otaa/page.tsx`, `apps/web/src/app/staff/otaa/page-client.tsx`
  - `apps/web/src/app/staff/odpa/page.tsx`, `apps/web/src/app/staff/odpa/page-client.tsx`
  - `apps/web/src/app/applicant/layout.tsx`, `apps/web/src/app/applicant/page.tsx`, `apps/web/src/app/applicant/page-client.tsx`
  - `apps/web/src/app/cadet/layout.tsx`, `apps/web/src/app/cadet/page.tsx`, `apps/web/src/app/cadet/page-client.tsx`
  - `apps/web/src/app/graduate/layout.tsx`, `apps/web/src/app/graduate/page.tsx`, `apps/web/src/app/graduate/page-client.tsx`
  - `apps/web/src/app/settings/layout.tsx`, `apps/web/src/app/settings/page.tsx`, `apps/web/src/app/settings/page-client.tsx`
  - `apps/web/src/app/help/layout.tsx`, `apps/web/src/app/help/page.tsx`, `apps/web/src/app/help/page-client.tsx`

### Stage 4 Modified Files
- **Shared Contracts:** `packages/shared/src/index.ts`
- **Backend API:** `apps/api/src/app.module.ts`, `apps/api/src/auth/auth.module.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/guards/permission.guard.ts`, `apps/api/src/command/command.controller.ts`, `apps/api/src/command/command.service.ts`, `apps/api/src/academics/academics.controller.ts`, `apps/api/src/discipline/discipline.controller.ts`, `apps/api/src/personnel/personnel.service.ts`
- **Frontend Portal, Chrome & Styling:** `apps/web/src/components/icon.tsx`, `apps/web/src/components/portal-nav.tsx`, `apps/web/src/components/portal-gate.tsx`, `apps/web/src/lib/session.ts`, `apps/web/src/lib/offices.ts`, `apps/web/src/lib/dev-preview.ts`, `apps/web/src/app/login/page-client.tsx`, `apps/web/src/app/staff/command/page-client.tsx`, `apps/web/src/app/globals.css`

### Dependencies Changed
- **Stage 2 Added:** `helmet@^9.0.0` (`node >=22.0.0`, matches root `package.json` `"engines": { "node": ">=22" }`).
- **Stage 3 Changed:** **None** (0 dependencies added, upgraded, or removed).
- **Stage 4 Changed:** **None** (0 dependencies added, upgraded, or removed; PDF/Excel exporters and icon extensions use existing workspace packages & standard APIs).
- **Audit (`bun audit`):** `helmet@9.0.0` reported **0 vulnerabilities**. (Pre-existing transitive advisories remain in `postcss` [4 advisories] and `zod@3.25.76` [1 high advisory] — unchanged.)

---

## 8. Architecture, Database, API, Auth & Integration Assessment (Updated)

- **Database:** Zero schema changes, zero migrations executed, zero records modified. Stage 4 stores OIC delegation, individual permission overrides, command directives, and staff appointment requests cleanly in existing `PlatformSetting` JSON keys while enforcing live Prisma queries across all 7 dashboards and updating existing `PersonnelRecord.positionId` on approved appointments.
- **API & Auth Preservation:** All existing authentication endpoints, DTOs, cookie names (`ocs_access`, `ocs_refresh`), cookie paths (`/api/v1`, `/api/v1/auth`), token TTLs (15m / 30d), JWT issuer/audience claims, `JwtAuthGuard`, applicant registration/verification, password reset, and staff invitations remain intact while `PermissionGuard` enforces Stage 4 RBAC rules server-side.
- **Module Compatibility (Render Safety):** `apps/api/src/auth/security/institutional-rbac.ts` is kept self-contained and CommonJS-safe for NestJS production compilation (`node dist/main`) while staying 100% locked in parity with ESM `packages/shared/src/institutional.ts` via automated unit tests.
- **Deployment & Integrations:** Render settings, Neon DB config, Gmail OAuth2 integration, and production environment variables were not modified.

---

## 9. Actual Test Results

| Check / Command | Scope | Result | Verified Details |
|---|---|---|---|
| `bun test apps/api/test/security-hardening.test.ts` | Helmet headers, Render trust proxy & IP extraction, login error normalization, refresh replay & session-family lineage, `LoginAttemptGuard`, CSRF/Origin validation, secure cookies | **PASS (13/13)** | Executed locally in Stage 2 (`67ms`). Caught and fixed Helmet v9 `xPoweredBy: true` behavior on initial run. |
| `bun test apps/api/test/cookies.test.ts` | Cookie header parsing & decoding | **PASS (4/4)** | Executed locally in Stage 2. |
| `bun test apps/api/test/application-workflow.test.ts` | Application workflow transitions | **PASS (3/3)** | Executed locally in Stage 2. |
| `bun test apps/api/test/handoffs.test.ts` | Interoffice handoff rules | **PASS (2/2)** | Executed locally in Stage 2. |
| `bun test apps/api/test/email-template.test.ts` | Email HTML/MIME sanitization | **PASS (1/1)** | Executed locally in Stage 2. |
| `npx tsc --noEmit --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes ...` | All 6 `apps/api/src/auth/security/*.ts` modules + `security-hardening.test.ts` + `cookies.test.ts` | **PASS (0 errors)** | Executed locally in Stage 2. |
| `bun test apps/web/test/api-client.test.ts` | Centralized API client: URL normalization, error parsing, JSON & `FormData` upload headers, single-flight coalesced `401` refresh + retry, `sessionExpired` emission, `/auth/login` non-refresh guard, binary blob refresh | **PASS (7/7)** | Executed locally in Stage 3 (`30/30` total passing with Stage 2 API unit suite in `98ms`). |
| `bun test apps/api/test/institutional-rbac.test.ts` | Exact 22 official positions, shared/API parity, 5-layer RBAC & revocations, Deputy OIC delegation expiry & scope, curriculum governance guardrail, confidential discipline evidence clearance, verified graduation gate, cadet isolation, and PDF/Excel export integrity | **PASS (9/9)** | Executed locally in Stage 4 (**36/36 total unit tests passing** across API + Web suites). |
| `lint_applet` (`@pmc-ocs/shared` + `@pmc-ocs/web` typecheck) | Shared contracts & Next.js frontend strict TypeScript | **PASS (exit 0)** | Executed after final Stage 4 edits (0 errors). |
| `compile_applet` (`@pmc-ocs/web` production build) | Next.js 15.5.31 production build & route validation (including all 7 dashboards + `/settings` + `/help`) | **PASS** | Executed after final Stage 4 edits (0 errors). |
| Live Browser Verification (`playwright-cli`, Stage 4 Rounds 1–2) | Desktop `1440x900` (all 7 dashboards: `/staff/command` 22 positions, Deputy OIC badge, `/staff/opaa` + embedded Staff Desk, `/staff/otaa` + curriculum guardrail, `/staff/odpa` + confidential guardrail, `/applicant` 5-step stepper + exam/mic unlock, `/cadet`, `/graduate`, `/settings`, `/help`; blocked direct unauthorized URLs; desktop sidebar collapse `272px→76px`), Mobile `390x844` (`/staff/command`, `/applicant`), and `prefers-reduced-motion: reduce` | **PASS** | Round 1 verified all 7 dashboards & direct URL blocking (`Access restricted.` / `Verified graduation required.`) and caught mobile topbar title overlap + mobile bottom bar label truncation; both fixed and verified in Round 2 (`noHeaderOverlap: true`, `overflowX: false`, all compact mobile bottom labels unclipped, `pillTransition: 0.001s`, 0 React/Next.js warnings). |
| Live API E2E login / refresh / RBAC / OIC / exports against PostgreSQL | Authenticated end-to-end backend endpoints, DB queries, and live cookie refresh | **NOT RUN IN SANDBOX** | Sandbox runs Next.js frontend without live NestJS API / PostgreSQL on port 4000; RBAC/OIC/guard/export logic is verified via unit tests and frontend portals via live Playwright checks, while live DB-backed E2E must run in staging/CI. |
| NestJS/Prisma-coupled unit tests (17 files in `apps/api/test/*.test.ts`, including `auth.service.test.ts`) | Full `AuthService`, `PermissionGuard`, alumni, attendance, degree, discipline, graduation, notifications, transcript services | **BLOCKED IN SANDBOX** | Sandbox workspace does not install `apps/api/node_modules` or generate Prisma client; run via CI `pnpm --filter @pmc-ocs/api run test:unit`. |
| API build/typecheck (`pnpm --filter @pmc-ocs/api typecheck && build`) & integration tests | Full NestJS API compilation + PostgreSQL integration suite | **NOT RUN IN SANDBOX** | Requires `pnpm install` + `prisma generate` + PostgreSQL in CI or staging. |

---

## 10. Remaining Defects & Risks

1. **Sandbox Git & API Runtime Boundary:** Local workspace has no `.git` folder and no running NestJS API / PostgreSQL on port 4000, so Git push, live authenticated E2E API/DB calls (including real DB dashboard metrics, appointment approval persistence, OIC persistence, and live PDF/Excel download responses), and full NestJS/Prisma compilation + integration tests must be executed in CI / staging before production deployment.
2. **In-Memory Throttling & LoginAttemptGuard Scope:** Both `@nestjs/throttler` and `LoginAttemptGuard` store counters in process memory (accurate for single-instance Render; migrate to Redis if scaling horizontally).
3. **Pre-existing Upstream Dependency Advisories (`bun audit`):** `postcss` (4 advisories) and `zod@3.25.76` (1 high advisory) remain in `apps/web` / `packages/shared` and should be upgraded in a dedicated dependency maintenance pass.
4. **Render Cross-Subdomain Cookie Consideration:** Default `SameSite=Lax` assumes web and API share the same site (via Render `/api/*` rewrite or shared parent domain). If served from separate `*.onrender.com` origins without `/api/*` rewrite, `COOKIE_SAME_SITE=none` (which enforces `secure: true`) must be explicitly configured.
5. **Pre-existing Architectural Items (Deferred to Stage 5+):** Missing `render.yaml` IaC, PostgreSQL binary blobs for document storage, unverified Gmail inbox deliverability, per-instructor grading scope, formal grade release workflow, global search coverage for handoffs/discipline, and full 8-phase curriculum catalog specification pending owner input.

---

## 11. Next Exact Development Task

- **STOP after Stage 4.** Await owner review of the Stage 4 report and explicit authorization before beginning Stage 5:
  1. Sync Stage 2 + Stage 3 + Stage 4 changes to `main` (regenerating `pnpm-lock.yaml` for `helmet@^9.0.0` and excluding sandbox-only preview files) and execute full CI (`@pmc-ocs/shared`, `@pmc-ocs/web`, `@pmc-ocs/api` typecheck, build, `test:unit`, `test:integration`).
  2. Verify live authenticated dashboards, RBAC enforcement, OIC delegation, staff appointment approvals, command directives, and PDF/Excel report exports against the staging API + Neon PostgreSQL.
  3. Receive owner direction for Stage 5 priorities (e.g., academic/grading workflow completions, upstream dependency upgrades, or staging deployment & Gmail QA).

---

## 11B. Stage 5 — Staff Appointment, Invitation, Onboarding, and Personnel Lifecycle Summary

- **Schema & Persistence:** **No Prisma schema migration introduced.** Reused existing `StaffInvitation` (SHA-256 `tokenHash`, `expiresAt`, `acceptedAt`, `revokedAt`), `PersonnelRecord`, `User`, `UserRole`, `Position`, `OrganizationUnit`, `EmailLog`, `Notification`, `AuditEvent`, and `PlatformSetting` (`institutional.staff_appointments` + `institutional.personnel_lifecycle`). Existing records and accounts preserved untouched.
- **6 Separated Institutional Concepts Enforced:** Account identity, system role, exact 22 official organizational positions, office assignment (`COMMAND | OPAA | OTAA | ODPA`), individual system permissions/overrides, and 7-state personnel lifecycle status (`ACTIVE | INACTIVE | SUSPENDED | ON_LEAVE | RESIGNED | RETIRED | REVOKED`).
- **Gmail Delivery Truthfulness:** Reused existing Gmail REST OAuth2 `MailerService` with `MailDeliveryCoordinator` (bounded transient retries on 429/5xx/network errors; never retries 400/401/403/404/OAuth; duplicate-send cooldown suppression; truthful `ACCEPTED_BY_GMAIL` / `DEVELOPMENT_PREVIEW` / `DUPLICATE_SUPPRESSED` / `FAILED` states; raw tokens never logged or returned in production).
- **Verified in Local Sandbox:**
  - `bun test` (6 standalone suites, 42 tests, 0 failures — including all 6 Stage 5 test groups + shared/API parity).
  - `compile_applet` (`@pmc-ocs/web` Next.js 15 production build) & `lint_applet` (`@pmc-ocs/shared` + `@pmc-ocs/web` TypeScript typechecks).
  - Live Playwright browser verification on Desktop (`1440x900`) and Mobile (`390x844` + `prefers-reduced-motion: reduce`) across `/staff/command#appointments`, `/staff/personnel`, `/invite/accept`, and `/staff/email` (mobile horizontal overflow caught at `482px` and resolved to `375px <= 390px`).
- **Pending Staging / CI Verification (Not Executed in Offline Sandbox):**
  - NestJS + Prisma end-to-end integration tests (`apps/api/test/integration/*.integration.test.ts` and NestJS service specs) requiring installed `@nestjs/*` runtime dependencies and live Neon PostgreSQL.
  - Real Gmail OAuth2 outbound invitation send test against a configured `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` / `GMAIL_REFRESH_TOKEN` / `GMAIL_SENDER_EMAIL` environment.

---

## 11C. Phase 6 — Admissions Management and OPAA Administration (6A–6F)

- **Zero Prisma Schema Migration:** All Phase 6 workflows reuse existing PostgreSQL tables (`Application`, `ApplicationReview`, `RecruitmentCycle`, `Announcement`, `ScreeningCriterion`, `ScreeningScore`, `EntranceExam`, `ExamAttempt`, `Interview`, `InterviewEvaluation`, `SelectionDecision`, `CadetBatch`, `CadetRecord`, `OfficeHandoff`, `OfficeHandoffEvent`, `Notification`, `EmailLog`, `AuditEvent`, and `PlatformSetting` under key `admissions.processing_records`). Zero destructive DB operations and zero Render/production config changes.
- **Checkpoints Completed:**
  - **Phase 6A — Applicant Management:**
    - Canonical shared contracts & pure engine: `packages/shared/src/admissions.ts`, `packages/shared/src/index.ts`, `apps/api/src/applications/admissions-engine.ts` (CommonJS-safe 1-for-1 parity verified by tests).
    - Zero-migration `PlatformSetting` processing helpers (`getAdmissionsProcessingMap`, `saveAdmissionProcessingRecord`) in `apps/api/src/auth/institutional-access.service.ts`.
    - Backend APIs in `apps/api/src/applications/`: enriched `GET /applications` (cycle/verification/sort filters + `pipelineCounts`), `GET /applications/:id` (full Applicant Dossier), `PATCH /applications/:id/verification` (5-item OPAA verification checklist + reviewer assignment), `POST /applications/:id/endorse` (OPAA-to-Command endorsement), `GET /applications/export?format=pdf|excel`, mandatory notes on `FOR_CORRECTION`/`REJECTED`, and Command-approval separation guardrail blocking non-Command staff from directly setting `ACCEPTED`.
    - Frontend `/staff/applications` (`apps/web/src/app/staff/applications/page-client.tsx` + `apps/web/src/lib/download.ts`): pipeline stage strip, multi-filter toolbar, PDF/Excel exports, expandable Applicant Dossier with interactive 5-item verification checklist, reviewer self-assignment, assessment snapshot, OPAA-to-Command endorsement form, and audit history.
  - **Phase 6B — Admission Processing:**
    - Fixed missing `NotificationsModule` import in `apps/api/src/screening/screening.module.ts`.
    - Added `GET /screening/applications/:id/summary` (weighted rubric calculation) and `GET /screening/interviewers` (active authorized interviewers) plus Command-approval separation guardrail in `apps/api/src/screening/screening.controller.ts` & `screening.service.ts`.
    - Upgraded `/staff/screening` (`apps/web/src/app/staff/screening/page-client.tsx`): fixed recruitment cycle fetch (`/public/recruitment-cycles/manage`), organized into `SlidingPill` tabs (`Rubric & Scoring`, `Entrance Exams`, `Interviews`, `Board & Endorsement`), live weighted rubric preview, interviewer dropdown, inline result-release confirmation (removed `window.confirm`), and OPAA-to-Command endorsement form.
  - **Phase 6C — Command Approval:**
    - Added `sendAdmissionDecisionNotice` and `sendCadetRegistrationConfirmation` to `apps/api/src/mail/mailer.service.ts` using `sendWithOutcome` + `MailDeliveryCoordinator` (dedup keys, bounded transient retries, truthful delivery status).
    - Added `GET /command/admissions` and `POST /command/admissions/:applicationId/decide` (`@RequirePositions("SCHOOL_COMMANDANT")` — School Commandant + active Deputy OIC only; supports `ACCEPTED`, `REJECTED`, `WAITLISTED`, `RETURN_TO_OPAA` with mandatory rationale, atomic `SelectionDecision` + `Application.status` + `ApplicationReview` + `AuditEvent`, in-app notifications, and Gmail decision notice) in `apps/api/src/command/command.controller.ts` & `command.service.ts`.
    - Added `"admissions"` (`Admission approvals`) tab in `/staff/command` (`apps/web/src/app/staff/command/page-client.tsx`) with OPAA-endorsed candidate dossiers, rubric/exam/interview snapshots, inline Command decision drawer, and Recent Command Admission Decisions register.
  - **Phase 6D — Cadet Registration:**
    - Added `NotificationsModule` to `apps/api/src/cadets/cadets.module.ts`.
    - Upgraded `apps/api/src/cadets/cadets.controller.ts` & `cadets.service.ts`: search/status/batch filtering on `GET /cadets`, `validateCadetEnrollmentEligibility` & collision-safe `formatCadetNumber`, atomic `OFFICER_CANDIDATE` role + `CadetRecord` + optional `OPAA → OTAA` `OfficeHandoff` creation, in-app + Gmail confirmation dispatch, `PATCH /cadets/:id/batch` batch reassignment, and `GET /cadets/export?format=pdf|excel` roster exports.
    - Upgraded `/staff/cadets` (`apps/web/src/app/staff/cadets/page-client.tsx`): strength KPI strip, PDF/Excel roster export, Command-approved waiting queue with batch picker & automatic OTAA handoff checkbox, batch creation with start/end dates, multi-filter toolbar, inline batch reassignment, and inline status confirmation drawer (removed `window.confirm`).
  - **Phase 6E — OPAA Administration:**
    - Fixed pre-existing Prisma relation bug in `apps/api/src/dashboards/dashboards.service.ts` (`cycle` → `recruitmentCycle` in `applicant()`).
    - Enriched `GET /dashboards/opaa` with live `admissionsPipeline`, `openCycle`, and active `batches` capacity summary.
    - Added `PATCH /public/recruitment-cycles/:id` (`apps/api/src/public/dto/edit-recruitment-cycle.dto.ts`, `public.controller.ts`, `public.service.ts`) so OPAA can update title, description, and schedule windows on non-archived cycles with audit logging.
    - Upgraded `/staff/opaa` (`apps/web/src/app/staff/opaa/page-client.tsx`) with End-to-End Admissions Pipeline Funnel, active cycle/batch summary, and Admissions PDF/Excel + Cadet Roster PDF exports.
    - Upgraded `/staff/recruitment` (`apps/web/src/app/staff/recruitment/page-client.tsx`) with cycle status summary strip and inline Edit Schedule drawer.
    - Added `.s6-*` ceremonial, mobile-safe styles in `apps/web/src/app/globals.css` preserving the existing Warm Ivory / Ceremonial Navy / Antique Gold / Maroon identity and single bottom `@media(prefers-reduced-motion:reduce)` guarantee.
  - **Phase 6F — Integration & Quality Assurance:**
    - Added `apps/api/test/admissions-opaa.test.ts` (10 unit tests covering shared/API parity, 6A checklist & mandatory notes, 6B weighted rubric & endorsement eligibility, 6C Commandant/Deputy OIC RBAC, 6D cadet registration eligibility & numbering, 6E pipeline counts & PDF/Excel formula-injection-safe report exports).
    - **Verified Locally:**
      - `bun test` across all 7 standalone suites: **52 pass, 0 fail**.
      - `lint_applet`: `@pmc-ocs/shared` + `@pmc-ocs/web` TypeScript checks passed (exit 0).
      - `compile_applet`: `@pmc-ocs/web` Next.js 15.5.31 production export build succeeded (0 errors).
      - Live Playwright CLI verification (`1440x900` desktop & `390x844` mobile) across `/staff/opaa`, `/staff/applications`, `/staff/screening`, `/staff/cadets`, `/staff/recruitment`, `/staff/command`, and `/applicant`: zero horizontal overflow (`scrollW <= innerW`), zero React/Next.js client errors.
    - **Pending Staging / CI Verification (Not Executed in Offline Sandbox):**
      - `pnpm --filter @pmc-ocs/api typecheck && build` and NestJS/Prisma DB integration tests against Neon PostgreSQL (`apps/api/node_modules` and live PostgreSQL are not installed in the preview sandbox).
      - Live Gmail OAuth2 outbound delivery verification for admission decisions (`sendAdmissionDecisionNotice`) and cadet registration confirmations (`sendCadetRegistrationConfirmation`).
      - GitHub sync/commit onto `main` (Git credentials are unavailable in the sandbox).

---

## 11D. Institutional Correction — Official Cadet ID Standard (`YY-00000`)

- **Authoritative Standard Enforced:** Replaced the incorrect `OCS-YYYY-NNNNN` Cadet ID generator with the authoritative PMC | Officer Candidate School format **`YY-00000`** (`YY` = 2-digit registration year, `00000` = 5-digit sequential identifier starting at `00001`). Application tracking codes (`OCS-YYYY-XXXXXXXX`), batch codes, and subject codes remain unaffected.
- **Concurrency-Safe, Non-Reusing Allocation (`apps/api/src/cadets/cadets.service.ts`):**
  - Serializes concurrent enrollments per 2-digit registration year using PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock(hashtext('pmc_ocs_cadet_id:' || yearPrefix))`).
  - Maintains a strictly monotonic high-water ledger in `PlatformSetting` (`cadets.id_sequence`) updated inside the same transaction as `CadetRecord` creation so previously issued identifiers are never reused even if a record is later deleted or dismissed.
  - Backed by the existing unique constraint on `cadet_records.cadetNumber` plus bounded `P2002` retry defense-in-depth (zero Prisma schema migration required).
- **Validation & Parity (`packages/shared/src/admissions.ts` ↔ `apps/api/src/applications/admissions-engine.ts`):**
  - Added `OFFICIAL_CADET_ID_REGEX`, `LEGACY_CADET_ID_REGEX`, `formatCadetNumber` (`YY-00000`), `isOfficialCadetNumber`, `isLegacyCadetNumber`, `isAcceptedExistingCadetNumber`, `classifyCadetNumber`, `parseCadetNumber`, `computeNextCadetSequence`, `identifyLegacyCadetIds`, `buildCorBarcodeValue`, and `parseCorVerificationInput` with strict 1-for-1 parity.
- **Cross-Module Consistency & Barcode/Verification Alignment:**
  - **COR PDF & Code 128B Barcode (`apps/api/src/degree/cor-pdf.ts`, `cor.service.ts`):** Hardened Code 128B encoder (`encodeCode128B`), embedded `<CADET_ID>:<VERIFICATION_CODE>` into newly generated COR barcodes with human-readable caption, validated accepted institutional Cadet IDs (official `YY-00000` + preserved legacy `OCS-YYYY-NNNNN`), and recorded `cadetNumber` in `COR_ISSUED`/`COR_REISSUED` audit metadata.
  - **Public COR Verification (`apps/api/src/degree/degree-progression.service.ts`, `apps/web/src/app/verify/page-client.tsx`):** Parses both `<CADET_ID>:<VERIFICATION_CODE>` scanned barcodes and legacy raw verification codes (100% backward compatible), cross-verifies scanned Cadet ID against stored `CadetRecord.cadetNumber` (flagging `CADET_ID_MISMATCH` on mismatch), and displays verified official `Cadet ID` on `/verify`.
  - **Academic Transcripts, Registrar & Personnel (`degree-progression.service.ts`, `personnel.service.ts`):** Exposed `cadetRecord.cadetNumber` on registrar enrollments, academic transcripts, and personnel directory/profile/search results.
  - **Cadet Registry UI (`apps/web/src/app/staff/cadets/page-client.tsx`):** Updated search hints and column header to `CADET ID` (`YY-00000`) and displays a non-destructive `Legacy ID (preserved)` marker only on historical `OCS-YYYY-NNNNN` rows.
- **Existing Data Safety & Separate Migration Documentation:**
  - Zero existing database records overwritten; zero destructive DB operations executed.
  - Added read-only audit endpoint `GET /cadets/id-audit` (`cadets.read`) to inspect official vs legacy `OCS-YYYY-NNNNN` records without mutating data.
  - Documented full standard, read-only SQL/API audit queries, and approval-gated migration protocol separately in `docs/database/CADET_ID_STANDARD_AND_MIGRATION.md`.
- **Automated Tests:** Added `apps/api/test/cadet-id-standard.test.ts` (7 tests covering `YY-00000` formatting, legacy/invalid validation, shared/API parity, monotonic non-reuse after deletion, 50-way concurrent allocation simulation, non-destructive legacy audit, and COR PDF + Code 128B barcode verification) and updated `apps/api/test/admissions-opaa.test.ts`, `apps/api/test/cor-generate.service.test.ts`, and `apps/api/test/cor.service.test.ts`.

---

## 11E. Authoritative Baseline Revalidation & Phase 7

- **Authoritative Starting Point:** All follow-on work now starts from the latest `main` commit reviewed on 2026-12-25: `b1d2d22a386c70df2fea9565c51f2d4d4980dcd8`. Older repository snapshots are not used as the development baseline.
- **Baseline Repair — Draft PR #64 (`fix/pnpm-version-quality-checks`):**
  - Pins `packageManager` and GitHub Actions to `pnpm@10.26.0`, matching the workspace `allowBuilds` policy and existing v9 lockfile format.
  - Changes the local shared dependency to `workspace:*`, synchronizes `pnpm-lock.yaml`, and enforces `pnpm install --frozen-lockfile`.
  - Removes the unused root Helmet dependency while retaining the API's direct dependency.
  - Repairs strict TypeScript errors in institutional access, Prisma settings writes, admissions map typing, cadet status/reporting, command/personnel lifecycle contracts, and mail metadata without disabling strict compiler checks.
  - Updates authentication test fixtures for the latest `InstitutionalAccessService` contract.
  - Blocks new legacy direct staff-invitation issuance/resend; new invitations must use the approved School Command appointment workflow. Existing invitation rows are preserved.
  - **Legacy invitation review before rollout:** Existing unlinked invitations remain compatible with the historical acceptance path until expiry; review any still-pending unlinked invitations before production rollout. No invitation records were bulk-revoked or deleted.
- **Phase 7 — Academic Authorization Boundary (Draft PR #67, stacked on PR #64):**
  - Instructors may manage assessments, view rosters, enter grades, and read grade records only for subjects assigned to their account (`AcademicSubject.instructorId`).
  - Training Officers, Academic Officers, the OCS Superintendent, and Super Admin retain institution-wide academic oversight.
  - Authenticated actor identity is passed to academic read endpoints and enforced in the service layer.
  - Assessment/grade writes and their audit events execute in the same Prisma transaction.
  - Integration coverage verifies assigned-subject access, cross-instructor denial, and institution-wide oversight.
- **CI Revalidation:** pnpm setup, frozen install, Prisma generation/validation, isolated CI migrations and role seeding, shared checks, API unit tests, API typecheck, and API build have passed on the latest baseline attempt. Recruitment integration testing exposed missing Origin headers in test requests; integration helpers were updated to send the configured `WEB_ORIGIN`, and the complete workflow is being rerun. CI PostgreSQL is ephemeral and is not the Neon production database.
- **Data/Deployment Safety:** No PR has been merged. No production or staging database has been modified, no existing records have been cleared, no Prisma schema migration has been added by these repairs, and no production deployment/configuration action has been taken.
- **Remaining Phase 8 Audit Items:**
  - Make read-modify-write updates to JSON-backed `PlatformSetting` records concurrency-safe (especially `admissions.processing_records`, permission overrides, and personnel lifecycle maps) to prevent lost updates under simultaneous staff actions.
  - Add compare-and-set/transactional protection to application status transitions and keep status changes, processing metadata, and audit events atomic.
  - Move admissions filtering/counting and pagination into database queries rather than loading all matching applications into application memory.
  - Review distributed rate-limit behavior across multiple API instances and complete live Gmail OAuth2 delivery verification separately from isolated CI.
  
---

## 12. Outstanding Approvals

- [x] **Confirmed:** `main` is the authoritative development branch.
- [ ] Owner review & GitHub sync/commit of Stage 2 + Stage 3 + Stage 4 + Stage 5 + Phase 6 + Official Cadet ID (`YY-00000`) correction onto `main` + full CI execution (including `@pmc-ocs/api` build, live Neon PostgreSQL integration tests, and live Gmail OAuth2 outbound checks).
- [ ] Owner review of `GET /cadets/id-audit` (or read-only SQL query in `docs/database/CADET_ID_STANDARD_AND_MIGRATION.md`) on production/staging to confirm whether any legacy `OCS-YYYY-NNNNN` records exist and whether to keep them preserved as-is (recommended) or approve an explicit audited migration window.
- [ ] Owner approval for any future production deployment steps (Neon snapshot, Render env var verification for `NODE_ENV=production`, `WEB_ORIGIN`, `STAFF_INVITATION_EXPIRY_HOURS`, Gmail OAuth secrets, and `/api/*` rewrite).
- [ ] Owner direction on next phase priorities after Phase 6F review.


