# Phase 15 — Academic Records and Transcript Management

## Delivered in this increment

- Candidate self-service transcript endpoint: `GET /api/v1/academics/me/transcript`.
- Staff transcript lookup endpoint: `GET /api/v1/academics/candidates/:candidateId/transcript`, protected by `grades.read`.
- Candidate transcript page at `/candidate/transcript`, linked from the candidate exam portal.
- Transcript aggregates assessment grades by subject using total earned points divided by total possible points. This avoids incorrectly averaging assessment percentages when assessments have different maximum scores.
- Shows subject code/title, phase, units, assessment count, earned/possible points, subject percentage, total units, units with recorded grades, and overall percentage.
- Transcript is generated from the currently recorded grades and clearly marked as an academic record, not a graduation/completion certificate.

## Data and safeguards

- Candidate self-service is bound to the authenticated account; the API confirms the account has the Officer Candidate role.
- Staff lookup requires the existing `grades.read` permission.
- No real-world personal data is added. Candidate identity uses existing Roblox-focused profile and Cadet ID fields.
- No grades are fabricated. Subjects without grades remain absent from the graded subject list; empty records return a clear no-grades state.
- This increment is read-only. Assessment creation and grade recording remain in the existing academic/grading workflows.

## Remaining before production

- Add official term/semester and enrollment history if the academy adopts a formal term structure.
- Add registrar review, transcript locking/signature, and downloadable signed transcript PDF.
- Validate role-by-role access and transcript calculations against a populated staging database.


## Registrar-issued transcript records

- Registrar permission `transcripts.issue` gates the official issuance endpoint.
- `POST /api/v1/academics/candidates/:candidateId/transcript/issue` creates a numbered, immutable JSON snapshot of the current transcript and records the issuing staff member and timestamp.
- Issuance is blocked when no grades have been recorded.
- `GET /api/v1/academics/me/transcripts/issued` returns the authenticated candidate's issued transcript records.
- Issuance is audit logged. Later grade changes do not alter an already-issued snapshot; a later re-issuance creates a separate numbered record.
- This is an immutable data record, not yet a signed PDF or a cryptographic signature. Revocation workflow and registrar UI remain outstanding.
