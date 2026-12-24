# Phase 11 — Discipline Management

## Status
Implementation and automated verification passed; manual acceptance remains. This phase is developed on `phase/11-discipline-management`, based on `integration/phases-1-10`. It is not merged or deployed.

## Organizational authority

### School command
1. School Commandant — Major General
2. Deputy School Commandant — Brigadier General
3. School Chief of Staff — Brigadier General
4. Commandant of Cadets — Colonel

### Directorate leadership
- Faculty Director — Colonel
- Deputy Faculty Director — Lieutenant Colonel
- Faculty Chief of Staff — Major

- Dean of Training and Academic Affairs (OTAA)
- Associate Dean of Training and Academic Affairs (OTAA)
- Chief of Staff for Training and Academic Affairs (OTAA)

- Director for Personnel and Administrative Affairs (OPAA)
- Deputy Director for Personnel and Administrative Affairs (OPAA)
- Chief of Staff for Personnel and Administrative Affairs (OPAA)

- Guidance Counselor (ODPA)
- Deputy Guidance Counselor (ODPA)
- Chief of Staff of Discipline and Personnel Accountability (ODPA)

### Operational staff
- Faculty Office: Head Faculty (Captain), Senior Faculty (1st Lieutenant), Junior Faculty (2nd Lieutenant)
- OTAA: Head Instructor, Senior Instructor, Junior Instructor
- OPAA: Head Administrative Officer, Senior Administrative Officer, Junior Administrative Officer
- ODPA: Head Disciplinarian Officer, Senior Disciplinarian Officer, Junior Disciplinarian Officer

### Cadet standing
- Cadet 1st Class
- Cadet 2nd Class
- Cadet 3rd Class
- Cadet 4th Class
- Probationary Cadet (applicant-stage standing)

The cadet classes are standing/classification labels, not commissioned officer ranks. A staff appointment/office is distinct from a person's military-style rank. The system must store and display these concepts separately.

## Phase 11 purpose
Provide a controlled, auditable process for recording, reviewing, resolving, appealing, and closing conduct or accountability incidents involving applicants/cadets or staff, subject to role permissions and the approved chain of command.

## Case lifecycle
1. **Reported** — an authorized reporter submits an incident report.
2. **Under review** — ODPA staff acknowledge and assess jurisdiction, completeness, and conflicts of interest.
3. **Investigation** — an assigned disciplinarian records evidence references, statements, and actions taken.
4. **For decision** — the case is referred to the authorized deciding authority.
5. **Decision issued** — an outcome and written rationale are recorded.
6. **Appealed** — an eligible subject submits an appeal for review by an authority not involved in the original decision.
7. **Resolved / Closed** — required actions are recorded and the case is closed.

A case may also be marked **Dismissed** with a reason. Status transitions must be validated server-side and every material change audited.

## Initial case data
- Case reference (system-generated, unique)
- Subject account (Roblox account; no real-world identity fields)
- Subject category (applicant/cadet/staff)
- Reporting account
- Incident date and report date
- Incident category and description
- Office/unit and relevant cadet class or staff appointment, where applicable
- Assigned ODPA case handler
- Evidence references/attachments metadata
- Case status, priority, and confidentiality level
- Findings, decision, rationale, corrective action, appeal, and closure details
- Created/updated timestamps and immutable audit history

Do not require legal name, home address, date of birth, phone number, or other real-world personal data. Do not store sensitive evidence in public URLs. Access to evidence must follow case-level authorization.

## Responsibility and access principles
- ODPA owns intake, assignment, investigation coordination, case records, and case workflow.
- Head, Senior, and Junior Disciplinarian Officers work only within their assigned permissions and case assignments.
- Guidance Counselor and Deputy Guidance Counselor are ODPA leadership offices; counseling notes must be separated from formal disciplinary findings and must not automatically become evidence.
- ODPA Chief of Staff coordinates office workflow and reporting; this title does not by itself grant unrestricted access to every confidential case.
- The original investigator must not decide an appeal of their own case.
- School Command authorities receive only the oversight and escalation access granted by explicit permissions.
- Faculty, OTAA, OPAA, and Commandant of Cadets may submit referrals or view only cases necessary to their assigned duties; they do not automatically receive ODPA case access.
- Cadets and applicants may view their own notices, decisions, and appeal status where the policy permits, but not confidential reporter details, witness information, or internal deliberations.
- Technical administrators do not receive routine access to confidential case content merely because they administer the platform.

## Authorization model
Use granular permissions rather than relying only on job-title strings:
- `discipline.read` — view cases explicitly authorized for the actor.
- `discipline.report` — submit incident reports/referrals.
- `discipline.assign` — assign/reassign case handlers.
- `discipline.investigate` — add investigation records and evidence references to assigned cases.
- `discipline.decide` — issue decisions within delegated authority.
- `discipline.appeal` — submit or administer appeals subject to separation of duties.
- `discipline.close` — close cases after required actions.
- `discipline.manage` — administrative configuration and exceptional oversight; must not bypass case-level privacy checks.

Existing broad `discipline.read` and `discipline.manage` permissions must be narrowed by case-level checks in service logic. A permission alone must not grant unrestricted access to every case.

## Initial outcome catalogue
Use configurable outcomes, not automatic punishment:
- No action / dismissed
- Counseling or guidance referral
- Verbal or written warning
- Restorative or corrective task
- Restricted privilege (time-bounded)
- Probationary status or review
- Referral to School Command for a higher-level decision
- Separation/dismissal recommendation

An outcome is not automatically applied to the cadet/personnel record. Any status change must be a separately authorized, explicit action with an audit event and an effective date.

## Safeguards
- Presumption of no finding until a decision is recorded.
- Record facts separately from allegations, opinions, and findings.
- Require a rationale for decisions, dismissals, and case closure.
- Prevent self-assignment/self-decision where conflicts exist.
- Require appeal review by a different authorized actor.
- Keep a complete audit trail for reads of highly confidential records as well as writes.
- Evidence is stored as private PostgreSQL binary data (not public URLs or local ephemeral files); uploads are limited to PDF/JPEG/PNG, checked against file signatures, and capped at 5 MB. Retrieval requires authenticated case-level authorization and is served as an attachment with `no-store` and `nosniff` headers. Production database encryption-at-rest and backup access controls remain infrastructure requirements.
- Never expose case records through public applicant endpoints.
- Use test-only database fixtures and never run integration tests against production.

## Acceptance checklist
- [x] Prisma schema and migrations for discipline cases, assignments, private evidence bytes, decisions, appeals, and case audit events.
- [x] ODPA API module with DTO validation, permission guards, and case-level authorization.
- [x] Report, assign, investigate, decide, dismiss, appeal, review, resolve, and close API workflows with server-side state and authority checks.
- [x] Conflict-of-interest and separation-of-duties enforcement for investigator/decision-maker and independent appeal reviewer.
- [ ] Cadet/applicant self-service notices limited to their own permitted records.
- [x] Role/permission seeds aligned to ODPA and command structure.
- [x] Frontend case queue, case detail, assignment, decision, dismissal, evidence upload/download, and appeal controls.
- [x] Unit tests for dismissal, evidence access/signatures/size, investigation, decision separation, appeals, review independence, closure, and subject-facing privacy.
- [x] Authenticated end-to-end integration test of the complete report-to-closure lifecycle with disposable test accounts and evidence upload/download; verifies denied subject evidence access.
- [x] Latest CI green on Phase 11 implementation commit `9325786e7e11cdbc976600fef548e8afe6a9b8e5` (API build/typecheck, unit tests, migrations, recruitment/cross-module/discipline integration checks, and web build).
- [ ] Manual role-based acceptance completed before Phase 11 is merged/deployed.

## Items requiring policy confirmation before final enforcement
1. Which office/role is the final deciding authority for ordinary cases: Guidance Counselor, ODPA Chief of Staff, or School Commandant/Commandant of Cadets?
2. Which decisions may ODPA issue directly, and which must be escalated to School Command?
3. Can staff be subjects of discipline cases, or is the first release limited to applicants and cadets?
4. What are the permitted appeal window and appeal authority?
5. Should counseling be a separate confidential service record, entirely separate from discipline cases?

Until these rules are confirmed, the system should support configurable delegation and escalation rather than hard-code a punishment authority.


## Evidence storage implementation notes

- Evidence binary data is stored in the private PostgreSQL `discipline_evidence.content` column. The migration is additive and ordered after the existing Phase 1–10 migrations.
- API upload endpoint: `POST /api/v1/discipline/cases/:id/evidence` (multipart field `file`, optional `description`).
- API download endpoint: `GET /api/v1/discipline/cases/:id/evidence/:evidenceId`.
- Only the assigned investigator or authorized ODPA oversight may upload. Downloads are restricted to assigned investigators, ODPA oversight/assignment staff, and authorized School Command reviewers for major/critical cases. Applicants/reporters do not receive evidence downloads.
- Accepted file signatures: PDF, JPEG, PNG. Maximum upload size: 5 MB. Download responses use attachment disposition, private no-store caching, and nosniff.
- Operational follow-up: configure encrypted database storage/backups and retention policy; add malware scanning before accepting production evidence. Do not use real personal information or sensitive real-world evidence in this fictional Roblox roleplay platform.
