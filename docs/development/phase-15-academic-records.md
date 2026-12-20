# Phase 15 — Academic Records and Transcript Management

## Delivered

- Candidate self-service transcript endpoint: `GET /api/v1/academics/me/transcript`.
- Staff transcript lookup endpoint: `GET /api/v1/academics/candidates/:candidateId/transcript`, protected by `grades.read`.
- Candidate transcript page at `/candidate/transcript`, linked from the exam portal.
- Registrar workspace at `/registrar/transcripts` for cadet search, academic review, transcript issuance, and transcript revocation.
- Transcript calculations use total earned points divided by total possible points, avoiding an unweighted average of assessment percentages.
- Subject rows include phase, subject code/title, units, assessment count, earned/possible points, and percentage.
- Summary includes units, subjects graded, and overall percentage.
- Registrar issuance creates a uniquely numbered immutable snapshot, records the issuer and timestamp, and blocks issuance when no grades exist.
- Candidate transcript history displays issued and revoked records; issued snapshots can be printed independently of later grade changes.
- Revocation requires a reason, changes the record to `REVOKED`, timestamps the action, and writes an audit event containing the reason.
- A4 portrait print stylesheet supports the browser's Print / Save as PDF workflow.

## Routes and permissions

- `GET /academics/me/transcript` — authenticated Officer Candidate.
- `GET /academics/me/transcripts/issued` — authenticated Officer Candidate; includes revoked history.
- `GET /academics/candidates/:candidateId/transcript` — `grades.read`.
- `GET /academics/candidates/:candidateId/transcripts` — `grades.read`.
- `POST /academics/candidates/:candidateId/transcript/issue` — `transcripts.issue`.
- `POST /academics/transcripts/:recordId/revoke` — `transcripts.revoke`, reason required (5–1000 characters).
- Registrar role receives `transcripts.issue` and `transcripts.revoke` in the seed definitions.

## Data and safeguards

- Candidate self-service is bound to the authenticated account; the API confirms the Officer Candidate role.
- Staff routes are permission guarded. Issuance and revocation are audit logged.
- Candidate identity uses existing Roblox-focused profile and Cadet ID fields; no real-world personal details are added.
- No grades or curriculum subjects are fabricated. Academic data comes from existing assessment and grade records.
- An issued snapshot is immutable with respect to later grade edits. A corrected record requires a new issuance; the old issue remains in history unless explicitly revoked.
- Transcript records are academic summaries, not graduation or completion certificates.

## Production validation still required

- Print / Save as PDF uses the browser print engine. A server-rendered branded PDF with embedded crest, barcode/verification endpoint, and cryptographic signature is not part of this increment.
- Official term/semester and enrollment history can be added if the academy adopts a formal term structure.
- Run role-by-role permission tests, issue/revoke lifecycle tests, grade calculation tests, and print inspection against a populated staging database.
- Apply the updated Prisma migration and seed definitions to the target environment before using the registrar workspace.
- Ensure the registrar route is linked from the deployed staff navigation/menu.

## Dependency

This PR is based on the Phase 14 COR automation branch and should be merged only after Phase 14. No CampusTrack files are included. No production deployment is performed by this phase.
