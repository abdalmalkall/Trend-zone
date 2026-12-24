BEGIN IMMEDIATE;
-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "productId" INTEGER NOT NULL,
    "size" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "colorHex" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "stock" INTEGER NOT NULL,
    "priceOverride" REAL,
    "imageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ShippingZone" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "governorate" TEXT NOT NULL,
    "deliveryFee" REAL,
    "estimatedDelivery" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "freeShippingThreshold" REAL
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" REAL NOT NULL,
    "minimum" REAL NOT NULL DEFAULT 0,
    "maximum" REAL,
    "starts" DATETIME,
    "ends" DATETIME,
    "totalLimit" INTEGER,
    "userLimit" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "Setting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "content" JSONB NOT NULL
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actor" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "User" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "basket" JSONB;
ALTER TABLE "User" ADD COLUMN "addresses" JSONB;
ALTER TABLE "Product" ADD COLUMN "gallery" JSONB;
ALTER TABLE "Product" ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Product" ADD COLUMN "originalPrice" REAL;
ALTER TABLE "Product" ADD COLUMN "material" TEXT;
ALTER TABLE "Product" ADD COLUMN "care" TEXT;
ALTER TABLE "Product" ADD COLUMN "sizeGuide" TEXT;
ALTER TABLE "Order" ADD COLUMN "delivery" JSONB;
ALTER TABLE "Order" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'COD';
ALTER TABLE "Order" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID';
ALTER TABLE "Order" ADD COLUMN "subtotal" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "discountAmount" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "shippingFee" REAL NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN "couponId" INTEGER REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Order" ADD COLUMN "couponCode" TEXT;
ALTER TABLE "Order" ADD COLUMN "fingerprint" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "variantId" INTEGER REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD COLUMN "selectedSize" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "selectedColor" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "skuSnapshot" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "productTitleSnapshot" TEXT;
ALTER TABLE "OrderItem" ADD COLUMN "productImageSnapshot" TEXT;
DROP INDEX "OrderItem_orderId_productId_key";
CREATE INDEX "Order_couponId_userId_idx" ON "Order"("couponId", "userId");
CREATE UNIQUE INDEX "OrderItem_orderId_productId_variantId_key" ON "OrderItem"("orderId", "productId", "variantId");
-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productId_size_color_key" ON "ProductVariant"("productId", "size", "color");

-- CreateIndex
CREATE UNIQUE INDEX "ShippingZone_governorate_key" ON "ShippingZone"("governorate");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");

UPDATE "Order" SET subtotal=total;
UPDATE OrderItem SET productTitleSnapshot=(SELECT title FROM Product WHERE id=productId), productImageSnapshot=(SELECT imageUrl FROM Product WHERE id=productId);
INSERT INTO ShippingZone(governorate) VALUES ('عمّان'),('الزرقاء'),('إربد'),('البلقاء'),('مادبا'),('جرش'),('عجلون'),('المفرق'),('الكرك'),('الطفيلة'),('معان'),('العقبة');
COMMIT;
