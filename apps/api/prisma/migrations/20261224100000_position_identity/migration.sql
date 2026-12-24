-- Official title, classification and office for each organizational position.
CREATE TYPE "PositionClassification" AS ENUM ('HIGH_COMMAND', 'HIGH_RANK', 'LOW_RANK');
ALTER TABLE "positions" ADD COLUMN "officialTitle" TEXT,
  ADD COLUMN "classification" "PositionClassification",
  ADD COLUMN "officeCode" TEXT;
