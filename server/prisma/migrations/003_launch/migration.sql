-- AlterTable
ALTER TABLE "User" ADD COLUMN "verifiedAt" DATETIME;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "acceptedAt" DATETIME;
ALTER TABLE "Order" ADD COLUMN "discountFils" BIGINT;
ALTER TABLE "Order" ADD COLUMN "policyVersion" TEXT;
ALTER TABLE "Order" ADD COLUMN "shippingFils" INTEGER;
ALTER TABLE "Order" ADD COLUMN "subtotalFils" BIGINT;
ALTER TABLE "Order" ADD COLUMN "totalFils" BIGINT;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN "unitFils" INTEGER;

-- AlterTable
ALTER TABLE "ShippingZone" ADD COLUMN "areas" JSONB;

-- AlterTable
ALTER TABLE "Coupon" ADD COLUMN "categories" JSONB;
ALTER TABLE "Coupon" ADD COLUMN "productIds" JSONB;

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN "updatedAt" DATETIME;

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderId" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" DATETIME,
    CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "orderNumber" INTEGER,
    "state" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContactMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AccountToken" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "digest" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "expires" DATETIME NOT NULL,
    "version" INTEGER NOT NULL,
    CONSTRAINT "AccountToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "price" REAL NOT NULL,
    "stock" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gallery" JSONB,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "originalPrice" REAL,
    "material" TEXT,
    "care" TEXT,
    "sizeGuide" TEXT,
    "shortDescription" TEXT,
    "subcategory" TEXT,
    "gender" TEXT,
    "brand" TEXT,
    "sku" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "isNew" BOOLEAN NOT NULL DEFAULT false,
    "altText" TEXT,
    "updatedAt" DATETIME,
    "priceFils" INTEGER
);
INSERT INTO "new_Product" ("care", "category", "createdAt", "description", "featured", "gallery", "id", "imageUrl", "material", "originalPrice", "price", "sizeGuide", "stock", "title") SELECT "care", "category", "createdAt", "description", "featured", "gallery", "id", "imageUrl", "material", "originalPrice", "price", "sizeGuide", "stock", "title" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");
CREATE INDEX "Product_archived_gender_id_idx" ON "Product"("archived", "gender", "id");
CREATE INDEX "Product_category_idx" ON "Product"("category");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "OrderEvent_orderId_id_idx" ON "OrderEvent"("orderId", "id");

-- CreateIndex
CREATE INDEX "ContactMessage_state_id_idx" ON "ContactMessage"("state", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AccountToken_digest_key" ON "AccountToken"("digest");

-- CreateIndex
CREATE INDEX "AccountToken_userId_purpose_idx" ON "AccountToken"("userId", "purpose");

-- CreateIndex
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");

