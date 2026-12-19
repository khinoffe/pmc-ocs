ALTER TABLE "organization_units" ADD COLUMN "headPersonnelId" TEXT;
CREATE UNIQUE INDEX "organization_units_headPersonnelId_key" ON "organization_units"("headPersonnelId");
ALTER TABLE "organization_units" ADD CONSTRAINT "organization_units_headPersonnelId_fkey" FOREIGN KEY ("headPersonnelId") REFERENCES "personnel_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;
