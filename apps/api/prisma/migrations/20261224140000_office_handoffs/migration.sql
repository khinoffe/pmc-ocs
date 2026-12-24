-- Tracked handoffs between offices. Additive only.
CREATE TYPE "HandoffStatus" AS ENUM ('SUBMITTED', 'RECEIVED', 'IN_PROGRESS', 'RETURNED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "office_handoffs" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "fromOffice" TEXT NOT NULL,
  "toOffice" TEXT NOT NULL,
  "linkedType" TEXT NOT NULL,
  "linkedId" TEXT NOT NULL,
  "linkedReference" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "status" "HandoffStatus" NOT NULL DEFAULT 'SUBMITTED',
  "ownerUserId" TEXT,
  "nextAction" TEXT NOT NULL,
  "openKey" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "office_handoffs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "office_handoffs_reference_key" ON "office_handoffs"("reference");
CREATE UNIQUE INDEX "office_handoffs_openKey_key" ON "office_handoffs"("openKey");
CREATE INDEX "office_handoffs_toOffice_status_idx" ON "office_handoffs"("toOffice", "status");
CREATE INDEX "office_handoffs_fromOffice_status_idx" ON "office_handoffs"("fromOffice", "status");

CREATE TABLE "office_handoff_events" (
  "id" TEXT NOT NULL,
  "handoffId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "HandoffStatus",
  "toStatus" "HandoffStatus" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "office_handoff_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "office_handoff_events_handoffId_createdAt_idx" ON "office_handoff_events"("handoffId", "createdAt");
ALTER TABLE "office_handoff_events" ADD CONSTRAINT "office_handoff_events_handoffId_fkey"
  FOREIGN KEY ("handoffId") REFERENCES "office_handoffs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
