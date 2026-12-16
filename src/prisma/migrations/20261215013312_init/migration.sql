-- CreateEnum
CREATE TYPE "Category" AS ENUM ('MEAT_AND_FISH', 'EGGS_AND_DAIRY', 'VEGETABLES', 'FRUIT', 'PANTRY', 'OTHER');

-- CreateEnum
CREATE TYPE "ItemState" AS ENUM ('TO_BUY', 'AT_HOME', 'USED', 'TOSSED');

-- CreateEnum
CREATE TYPE "UseBySource" AS ENUM ('ESTIMATE', 'PACKAGE');

-- CreateEnum
CREATE TYPE "ShelfLifeSource" AS ENUM ('TYPICAL', 'ADJUSTED');

-- CreateTable
CREATE TABLE "Store" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "shelfLifeDays" INTEGER,
    "nonPerishable" BOOLEAN NOT NULL DEFAULT false,
    "shelfLifeSource" "ShelfLifeSource" NOT NULL DEFAULT 'TYPICAL',
    "usualStoreId" INTEGER,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "storeId" INTEGER,
    "state" "ItemState" NOT NULL DEFAULT 'TO_BUY',
    "note" TEXT,
    "boughtOn" DATE,
    "useBy" DATE,
    "useBySource" "UseBySource",
    "resolvedOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Store_nameKey_key" ON "Store"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "Product_nameKey_key" ON "Product"("nameKey");

-- CreateIndex
CREATE INDEX "Product_category_idx" ON "Product"("category");

-- CreateIndex
CREATE INDEX "Item_productId_idx" ON "Item"("productId");

-- CreateIndex
CREATE INDEX "Item_state_idx" ON "Item"("state");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_usualStoreId_fkey" FOREIGN KEY ("usualStoreId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Shelf life must be absent for non-perishables, or between 1 and 999 days otherwise
ALTER TABLE "Product" ADD CONSTRAINT "Product_shelfLife_valid" CHECK (
  ("nonPerishable" AND "shelfLifeDays" IS NULL)
  OR (NOT "nonPerishable" AND "shelfLifeDays" BETWEEN 1 AND 999)
);

-- A product can appear on the shopping list at most once
CREATE UNIQUE INDEX "Item_productId_toBuy_key" ON "Item"("productId") WHERE "state" = 'TO_BUY'::"ItemState";
