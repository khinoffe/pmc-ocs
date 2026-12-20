CREATE TYPE "TranscriptRecordStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "transcript_records" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "issuedById" TEXT NOT NULL,
  "transcriptNo" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "status" "TranscriptRecordStatus" NOT NULL DEFAULT 'ISSUED',
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "transcript_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "transcript_records_transcriptNo_key" ON "transcript_records"("transcriptNo");
CREATE INDEX "transcript_records_candidateId_issuedAt_idx" ON "transcript_records"("candidateId", "issuedAt");
CREATE INDEX "transcript_records_status_issuedAt_idx" ON "transcript_records"("status", "issuedAt");

ALTER TABLE "transcript_records" ADD CONSTRAINT "transcript_records_candidateId_fkey"
  FOREIGN KEY ("candidateId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transcript_records" ADD CONSTRAINT "transcript_records_issuedById_fkey"
  FOREIGN KEY ("issuedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
