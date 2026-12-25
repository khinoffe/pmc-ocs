import test from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import * as SharedAdmissions from "../../../packages/shared/src/admissions";
import {
  buildCorBarcodeValue,
  CADET_ID_SEQUENCE_SETTING_KEY,
  classifyCadetNumber,
  computeNextCadetSequence,
  formatCadetNumber,
  identifyLegacyCadetIds,
  isAcceptedExistingCadetNumber,
  isLegacyCadetNumber,
  isOfficialCadetNumber,
  LEGACY_CADET_ID_REGEX,
  MAX_CADET_ID_SEQUENCE,
  normalizeRegistrationYearTwoDigit,
  OFFICIAL_CADET_ID_REGEX,
  parseCadetNumber,
  parseCorVerificationInput,
} from "../src/applications/admissions-engine";
import { encodeCode128B, renderCorPdf } from "../src/degree/cor-pdf";

test("Official Cadet ID standard: formatCadetNumber strictly produces YY-00000 and never OCS-YYYY-NNNNN", () => {
  assert.equal(formatCadetNumber(2026, 1), "26-00001");
  assert.equal(formatCadetNumber(2026, 42), "26-00042");
  assert.equal(formatCadetNumber(2026, 99999), "26-99999");
  assert.equal(formatCadetNumber(26, 7), "26-00007");
  assert.equal(formatCadetNumber(2005, 3), "05-00003");
  assert.equal(formatCadetNumber(2100, 1), "00-00001");
  assert.equal(formatCadetNumber(2026, 0), "26-00001");
  assert.equal(formatCadetNumber(2026, -5), "26-00001");

  // Must NEVER emit deprecated OCS-YYYY-NNNNN format
  assert.equal(formatCadetNumber(2026, 1).startsWith("OCS-"), false);
  assert.match(formatCadetNumber(2026, 1), OFFICIAL_CADET_ID_REGEX);

  // Capacity overflow and invalid inputs throw RangeError
  assert.throws(() => formatCadetNumber(2026, MAX_CADET_ID_SEQUENCE + 1), RangeError);
  assert.throws(() => formatCadetNumber(-1, 1), RangeError);
  assert.throws(() => formatCadetNumber(2026, Number.NaN), RangeError);
  assert.equal(normalizeRegistrationYearTwoDigit(2026), "26");
});

test("Official Cadet ID validation: distinguishes YY-00000, preserved legacy OCS-YYYY-NNNNN, and invalid values", () => {
  assert.equal(isOfficialCadetNumber("26-00001"), true);
  assert.equal(isOfficialCadetNumber("26-99999"), true);
  assert.equal(isOfficialCadetNumber("00-00001"), true);

  // Zero sequence and legacy/malformed values are rejected as official IDs
  assert.equal(isOfficialCadetNumber("26-00000"), false);
  assert.equal(isOfficialCadetNumber("OCS-2026-00001"), false);
  assert.equal(isOfficialCadetNumber("2026-00001"), false);
  assert.equal(isOfficialCadetNumber("26-0001"), false);
  assert.equal(isOfficialCadetNumber("26-000001"), false);
  assert.equal(isOfficialCadetNumber("AB-00001"), false);

  // Legacy format recognition (read-only preservation without overwriting)
  assert.equal(isLegacyCadetNumber("OCS-2026-00001"), true);
  assert.equal(isLegacyCadetNumber("OCS-2026-00000"), false);
  assert.equal(isLegacyCadetNumber("26-00001"), false);
  assert.match("OCS-2026-00001", LEGACY_CADET_ID_REGEX);

  // Existing-record acceptance allows both official and preserved legacy IDs
  assert.equal(isAcceptedExistingCadetNumber("26-00001"), true);
  assert.equal(isAcceptedExistingCadetNumber("OCS-2026-00001"), true);
  assert.equal(isAcceptedExistingCadetNumber("26-00000"), false);
  assert.equal(isAcceptedExistingCadetNumber("INVALID"), false);

  assert.equal(classifyCadetNumber("26-00015"), "OFFICIAL");
  assert.equal(classifyCadetNumber("OCS-2026-00015"), "LEGACY");
  assert.equal(classifyCadetNumber("CADET-15"), "UNKNOWN");

  assert.deepEqual(parseCadetNumber("26-00123"), {
    raw: "26-00123",
    format: "OFFICIAL",
    yearTwoDigit: 26,
    fullYear: null,
    sequence: 123,
  });
  assert.deepEqual(parseCadetNumber("OCS-2026-00123"), {
    raw: "OCS-2026-00123",
    format: "LEGACY",
    yearTwoDigit: 26,
    fullYear: 2026,
    sequence: 123,
  });
  assert.equal(parseCadetNumber("BAD-ID"), null);
});

test("Shared and API Cadet ID utilities maintain strict 1-for-1 parity", () => {
  assert.equal(SharedAdmissions.CADET_ID_SEQUENCE_SETTING_KEY, CADET_ID_SEQUENCE_SETTING_KEY);
  assert.equal(SharedAdmissions.formatCadetNumber(2026, 1), formatCadetNumber(2026, 1));
  assert.equal(SharedAdmissions.formatCadetNumber(2027, 456), formatCadetNumber(2027, 456));
  assert.equal(SharedAdmissions.isOfficialCadetNumber("26-00001"), isOfficialCadetNumber("26-00001"));
  assert.equal(SharedAdmissions.isLegacyCadetNumber("OCS-2026-00001"), isLegacyCadetNumber("OCS-2026-00001"));
  assert.equal(
    SharedAdmissions.computeNextCadetSequence(2026, ["26-00001", "26-00004"], 6),
    computeNextCadetSequence(2026, ["26-00001", "26-00004"], 6),
  );
  assert.equal(
    SharedAdmissions.buildCorBarcodeValue("26-00001", "VERIFY12345"),
    buildCorBarcodeValue("26-00001", "VERIFY12345"),
  );
  assert.deepEqual(
    SharedAdmissions.parseCorVerificationInput("26-00001:VERIFY12345"),
    parseCorVerificationInput("26-00001:VERIFY12345"),
  );
});

test("Monotonic non-reuse guarantee: deleted records and other years never cause ID reuse", () => {
  // First ID of 2026 even when 2025 had 99 cadets and legacy OCS-2026 records exist
  assert.equal(
    computeNextCadetSequence(2026, ["25-00099", "OCS-2026-00001", "OCS-2026-00002"], 0),
    1,
  );

  // Existing official records advance normally
  assert.equal(computeNextCadetSequence(2026, ["26-00001", "26-00002", "26-00003"], 3), 4);

  // Record 26-00005 was previously issued (persistedHighWaterMark = 5) and later deleted;
  // next ID MUST be 26-00006, NEVER reusing 26-00005
  const nextAfterDeletion = computeNextCadetSequence(2026, ["26-00001", "26-00002", "26-00003"], 5);
  assert.equal(nextAfterDeletion, 6);
  assert.equal(formatCadetNumber(2026, nextAfterDeletion), "26-00006");

  // If DB somehow has a higher ID than persisted ledger, DB high-water wins (no collision)
  assert.equal(computeNextCadetSequence(2026, ["26-00012"], 4), 13);
});

test("Concurrency-safe serialized allocator prevents duplicates and never reuses deleted IDs under 50 parallel registrations", async () => {
  // Simulates PostgreSQL pg_advisory_xact_lock + PlatformSetting ledger + unique cadet_records table
  const storedRecords = new Map<string, { id: string; cadetNumber: string }>();
  const sequenceLedger: Record<string, number> = {};
  const everIssued = new Set<string>();

  // Tail-chained async mutex mirroring pg_advisory_xact_lock per registration year
  const locks = new Map<string, Promise<void>>();
  async function withYearLock<T>(yearPrefix: string, fn: () => Promise<T>): Promise<T> {
    const prev = locks.get(yearPrefix) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    locks.set(yearPrefix, prev.then(() => next));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async function enrollSimulated(index: number, year: number): Promise<string> {
    const yy = normalizeRegistrationYearTwoDigit(year);
    return withYearLock(yy, async () => {
      // Simulate async DB I/O latency inside the transaction
      await new Promise((resolve) => setTimeout(resolve, index % 3));
      const existing = Array.from(storedRecords.values()).map((r) => r.cadetNumber);
      const nextSeq = computeNextCadetSequence(year, existing, sequenceLedger[yy] ?? 0);
      const cadetNumber = formatCadetNumber(year, nextSeq);

      // Unique DB index assertion
      assert.equal(storedRecords.has(cadetNumber), false, `Duplicate active ID: ${cadetNumber}`);
      // Non-reuse assertion
      assert.equal(everIssued.has(cadetNumber), false, `Reused historical ID: ${cadetNumber}`);

      sequenceLedger[yy] = nextSeq;
      storedRecords.set(cadetNumber, { id: `cadet-${index}`, cadetNumber });
      everIssued.add(cadetNumber);

      // Periodically delete an earlier record to prove deleted IDs are never re-issued
      if (index === 10 || index === 25) {
        storedRecords.delete(cadetNumber);
      }

      return cadetNumber;
    });
  }

  const issued = await Promise.all(Array.from({ length: 50 }, (_, i) => enrollSimulated(i + 1, 2026)));
  assert.equal(issued.length, 50);
  assert.equal(new Set(issued).size, 50);
  for (const id of issued) {
    assert.equal(isOfficialCadetNumber(id), true);
  }
  const sorted = [...issued].sort();
  assert.equal(sorted[0], "26-00001");
  assert.equal(sorted[49], "26-00050");
  assert.equal(sequenceLedger["26"], 50);
});

test("Existing data safety: identifyLegacyCadetIds detects OCS-YYYY-NNNNN records without mutating them", () => {
  const snapshot = [
    { id: "c-1", cadetNumber: "OCS-2026-00001" },
    { id: "c-2", cadetNumber: "26-00001" },
    { id: "c-3", cadetNumber: "OCS-2026-00002" },
    { id: "c-4", cadetNumber: "26-00002" },
    { id: "c-5", cadetNumber: "TEMP-99" },
  ];
  const frozenCopy = JSON.stringify(snapshot);
  const report = identifyLegacyCadetIds(snapshot);

  assert.equal(report.totalRecords, 5);
  assert.equal(report.officialCount, 2);
  assert.equal(report.legacyCount, 2);
  assert.equal(report.unknownCount, 1);
  assert.deepEqual(
    report.legacyRecords.map((r) => r.cadetNumber),
    ["OCS-2026-00001", "OCS-2026-00002"],
  );
  assert.deepEqual(
    report.unknownRecords.map((r) => r.cadetNumber),
    ["TEMP-99"],
  );
  // Original records remain completely untouched
  assert.equal(JSON.stringify(snapshot), frozenCopy);
});

test("COR PDF and Code 128B barcode system properly encodes and parses official YY-00000 Cadet ID", () => {
  const cadetId = formatCadetNumber(2026, 7);
  const verificationCode = "A1B2C3D4E5F6G7H8I9J0";
  const barcodePayload = buildCorBarcodeValue(cadetId, verificationCode);
  assert.equal(barcodePayload, "26-00007:A1B2C3D4E5F6G7H8I9J0");

  // Verify Code 128B bar sequence is purely digits [1-4], valid start/stop, and no undefined entries
  const bars = encodeCode128B(barcodePayload);
  assert.match(bars, /^[1-4]+$/);
  // Start Code B ("211214") and Stop ("2331112")
  assert.equal(bars.startsWith("211214"), true);
  assert.equal(bars.endsWith("2331112"), true);

  // Barcode verification parser supports both new CADET_ID:CODE and legacy raw verification codes
  assert.deepEqual(parseCorVerificationInput(`  ${barcodePayload.toLowerCase()}  `), {
    verificationCode,
    claimedCadetNumber: "26-00007",
  });
  assert.deepEqual(parseCorVerificationInput(`  ${verificationCode.toLowerCase()}  `), {
    verificationCode,
    claimedCadetNumber: null,
  });

  // Render full COR PDF with official YY-00000 Cadet ID and confirm valid PDF structure + embedded ID text
  const pdf = renderCorPdf({
    certificateNo: "PMC-OCS-2026-ABCDEF12",
    verificationCode,
    verifyUrl: "https://pmc-ocs.example/verify",
    issuedAt: new Date("2026-06-15T00:00:00.000Z"),
    cadetNumber: cadetId,
    robloxUsername: "OfficerCandidate07",
    age: 20,
    rank: "Officer Candidate",
    unit: "1st Training Company",
    position: "Cadet",
    program: "BMS",
    course: "OCC",
    phase: "P01 • Foundation",
    batch: "Class 2026 Alpha",
    enrolledAt: new Date("2026-06-01T00:00:00.000Z"),
    subjects: [{ code: "OCS-101", title: "Marine Leadership Fundamentals", units: 3 }],
  });

  assert.equal(pdf.subarray(0, 8).toString("latin1"), "%PDF-1.7");
  assert.equal(pdf.toString("latin1").includes("%%EOF"), true);

  // Inflate the FlateDecode page stream to confirm the official 26-00007 Cadet ID is hex-encoded inside the PDF
  const raw = pdf.toString("latin1");
  const flateMatches = [...raw.matchAll(/\/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/g)];
  assert.ok(flateMatches.length >= 1);
  const match = flateMatches[0]!;
  const streamStart = (match.index ?? 0) + match[0].length;
  const streamLen = Number(match[1]);
  const inflated = inflateSync(pdf.subarray(streamStart, streamStart + streamLen)).toString("latin1");
  const expectedHex = Buffer.from(cadetId, "latin1").toString("hex");
  assert.equal(inflated.includes(expectedHex), true, "Rendered COR PDF stream must contain official YY-00000 Cadet ID");
});
