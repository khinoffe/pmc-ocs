# PMC | Officer Candidate School — Official Cadet ID Standard & Legacy Migration Protocol

**Authoritative Standard:** `YY-00000`
**Deprecated Format:** `OCS-YYYY-NNNNN` (must **never** be generated for new registrations)
**Effective Baseline:** `main` branch (Institutional Correction following Phase 6)

---

## 1. Authoritative Cadet ID Format (`YY-00000`)

All newly registered Officer Candidates in the PMC | Officer Candidate School Management System are issued a permanent institutional Cadet ID formatted strictly as:

```text
YY-00000
```

| Segment | Meaning | Validation Rule | Example |
| --- | --- | --- | --- |
| `YY` | Two-digit registration year (`admittedAt.getUTCFullYear() % 100`) | Exactly 2 ASCII digits (`00`–`99`) | `26` (for 2026) |
| `-` | Fixed institutional hyphen delimiter | Literal `-` | `-` |
| `00000` | Five-digit strictly monotonic sequential identifier per registration year | Zero-padded integer `00001`–`99999` (`00000` is never issued) | `00001`, `00128` |

**Examples of valid official Cadet IDs:** `26-00001`, `26-00042`, `27-00001`.

> **Distinct Identifiers (Unchanged):**
> - **Application Tracking Codes** remain `OCS-YYYY-XXXXXXXX` (e.g., `OCS-2026-A1B2C3D4`).
> - **Cadet Batch Codes** remain institution-defined codes (e.g., `OCS-2026-A`).
> - **Subject Codes** (e.g., `OCS-101`), **COR Numbers** (`PMC-OCS-YYYY-XXXXXXXX`), **Graduation/Commissioning/Alumni Numbers** remain separate document identifiers.

---

## 2. Concurrency-Safe, Non-Reusing Allocation Mechanism

Implemented in `CadetsService.enroll()` (`apps/api/src/cadets/cadets.service.ts`) backed by pure helpers in `apps/api/src/applications/admissions-engine.ts` and `packages/shared/src/admissions.ts`:

1. **Per-Year PostgreSQL Transaction Advisory Lock:**
   Inside `prisma.$transaction`, the allocator acquires a transaction-scoped PostgreSQL advisory lock:
   ```sql
   SELECT pg_advisory_xact_lock(hashtext('pmc_ocs_cadet_id:' || $yearPrefix));
   ```
   Concurrent registrations within the same registration year serialize cleanly across all API instances without requiring schema DDL changes.
2. **Monotonic High-Water Ledger (`PlatformSetting` key `cadets.id_sequence`):**
   - Stores `{ "<YY>": <highestIssuedSequence> }` inside the same transaction.
   - Next sequence = `max(persistedHighWaterMark, maxExistingOfficialSequenceInYear) + 1`.
   - **Never reuses previously issued IDs:** Even if a `CadetRecord` is later dismissed, archived, or deleted in an emergency recovery, the ledger never decrements.
3. **Database Uniqueness & Retry Defense-in-Depth:**
   - Backed by the existing unique index on `cadet_records."cadetNumber"`.
   - Outer bounded retry loop (`MAX_CADET_ID_ALLOCATION_RETRIES = 5`) handles any external `P2002` unique conflict cleanly.

---

## 3. Cross-Module Consistency & Barcode Verification

| Module | Behavior with `YY-00000` |
| --- | --- |
| **Applicant Conversion & Cadet Registration (`CadetsService`)** | Generates `YY-00000` atomically on Command-approved `ACCEPTED` applications; stamps `cadetIdStandard: "YY-00000"` in `CADET_ENROLLED` audit events, notifications, OTAA handoffs, and Gmail confirmation emails. |
| **Personnel Records (`PersonnelService`)** | Exposes `user.cadetRecord.cadetNumber` on personnel directory & profile payloads and indexes it in personnel search when a graduate/candidate holds a staff personnel record. |
| **Academic & Registrar Records (`DegreeProgressionService`)** | Exposes `student.cadetRecord.cadetNumber` on `registrarEnrollments()` and `student.cadetNumber` on `transcript()`. |
| **Graduation, Commissioning & Alumni (`GraduationService`, `AlumniService`)** | Reads `cadet.cadetNumber` dynamically with no hardcoded prefix assumptions; searchable by `YY-00000` or preserved legacy IDs. |
| **Certificate of Registration PDF (`cor-pdf.ts`, `CorService`)** | Prints `CADET ID` in Section `01 CADET INFORMATION`, Section `04 CERTIFICATE VALIDATION`, and underneath the Code 128B barcode. Encodes `<CADET_ID>:<VERIFICATION_CODE>` (e.g., `26-00001:A1B2C3D4E5F6G7H8I9J0`) into the Code 128B barcode. Records `cadetNumber` in `COR_ISSUED`/`COR_REISSUED` audit events. |
| **Public Verification (`/verify` & `DegreeProgressionService.verifyCor`)** | Accepts both newly scanned `<CADET_ID>:<VERIFICATION_CODE>` barcodes and legacy raw `<VERIFICATION_CODE>` inputs (100% backward compatible). Cross-verifies the scanned Cadet ID against the stored `CadetRecord.cadetNumber` (rejecting mismatched/tampered barcodes with `CADET_ID_MISMATCH`) and displays the verified official `Cadet ID` on `/verify`. |

---

## 4. Existing Data Safety Policy (Mandatory)

- **No silent overwrites:** Previously issued `OCS-YYYY-NNNNN` identifiers in production or staging databases are **preserved untouched**.
- **Full runtime compatibility:** Read, search, attendance, graduation, alumni, and COR generation/verification workflows accept both official `YY-00000` and preserved legacy `OCS-YYYY-NNNNN` identifiers (`isAcceptedExistingCadetNumber`).
- **No unapproved production migrations:** No SQL `UPDATE` script or Prisma data migration has been executed against production data.

---

## 5. Non-Destructive Audit Procedure (Identifying Existing `OCS-YYYY-NNNNN` Records)

### Option A — Authenticated Read-Only API Audit (OPAA / Command)
Call the read-only endpoint (`cadets.read` permission):
```http
GET /cadets/id-audit
```
Returns counts and IDs of `officialCount` (`YY-00000`), `legacyCount` (`OCS-YYYY-NNNNN`), `unknownCount`, and the current `sequenceLedger` without modifying any row.

### Option B — Read-Only PostgreSQL Inspection Query
```sql
SELECT
  id,
  "cadetNumber",
  status,
  "admittedAt",
  CASE
    WHEN "cadetNumber" ~ '^[0-9]{2}-[0-9]{5}$' AND substring("cadetNumber" from 4)::int >= 1 THEN 'OFFICIAL'
    WHEN "cadetNumber" ~ '^OCS-[0-9]{4}-[0-9]{5}$' AND substring("cadetNumber" from 10)::int >= 1 THEN 'LEGACY'
    ELSE 'UNKNOWN'
  END AS id_format
FROM cadet_records
ORDER BY "admittedAt" ASC;
```

---

## 6. Approval-Gated Legacy Migration Protocol (NOT Executed Automatically)

**Default Institutional Recommendation:** Leave previously issued legacy `OCS-YYYY-NNNNN` identifiers intact if they were already printed on issued CORs, graduation records, or external rosters, and apply `YY-00000` strictly to all new registrations going forward.

If the School Commandant and OPAA Director **explicitly authorize** re-issuing legacy `OCS-YYYY-NNNNN` records into `YY-00000`:

1. **Snapshot First:** Take a verified Neon PostgreSQL backup snapshot before any write operation.
2. **Audit Scope:** Run Section 5's read-only query and verify whether any legacy cadet already holds an issued COR (`cor_records`), graduation record (`graduation_records`), commissioning record (`commissioning_records`), or alumni record (`alumni_records`).
3. **Freeze Registration Window:** Temporarily pause OPAA cadet enrollment during the maintenance window.
4. **Deterministic Mapping & Audit Trail (Requires Written Approval):**
   - For each approved legacy record, allocate a fresh `YY-00000` ID using `admittedAt`'s 2-digit year and the monotonic `cadets.id_sequence` ledger (never colliding with existing `YY-00000` IDs).
   - Write an explicit `AuditEvent` (`CADET_ID_LEGACY_MIGRATED`) storing `{ previousCadetNumber, newCadetNumber, approvalReference }` for every migrated record.
   - Update `PlatformSetting` (`cadets.id_sequence`) to the highest sequence assigned per year.
5. **COR Re-Issuance:** Any migrated cadet with an active `ISSUED` COR must have the old COR revoked (reason: `Legacy Cadet ID migrated to official YY-00000 standard`) and a replacement COR generated so the printed PDF and Code 128B barcode reflect the new `YY-00000` Cadet ID.
6. **Notify Affected Cadets:** Dispatch official notice to each affected cadet confirming their updated `YY-00000` Cadet ID.
