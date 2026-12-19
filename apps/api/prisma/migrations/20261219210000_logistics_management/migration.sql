CREATE TYPE "LogisticsMovementType" AS ENUM ('RECEIVED', 'ISSUED', 'RETURNED', 'ADJUSTED');
CREATE TABLE "logistics_items" (
  "id" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT,
  "unit" TEXT NOT NULL DEFAULT 'piece',
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "reorderLevel" INTEGER NOT NULL DEFAULT 0,
  "location" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "logistics_items_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "logistics_movements" (
  "id" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "recipientId" TEXT,
  "type" "LogisticsMovementType" NOT NULL,
  "quantity" INTEGER NOT NULL,
  "reference" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "logistics_movements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "logistics_items_sku_key" ON "logistics_items"("sku");
CREATE INDEX "logistics_items_category_isActive_idx" ON "logistics_items"("category", "isActive");
CREATE INDEX "logistics_items_quantity_reorderLevel_idx" ON "logistics_items"("quantity", "reorderLevel");
CREATE INDEX "logistics_movements_itemId_createdAt_idx" ON "logistics_movements"("itemId", "createdAt");
CREATE INDEX "logistics_movements_recipientId_createdAt_idx" ON "logistics_movements"("recipientId", "createdAt");
ALTER TABLE "logistics_movements" ADD CONSTRAINT "logistics_movements_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "logistics_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "logistics_movements" ADD CONSTRAINT "logistics_movements_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "logistics_movements" ADD CONSTRAINT "logistics_movements_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
