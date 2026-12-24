import { db } from "./db.js";
import { HttpError } from "./http.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { field, id } from "./http.js";
export const mobile = field(25)
  .transform((v) => v.replace(/[ ()-]/g, ""))
  .pipe(z.string().regex(/^(?:0|\+962|00962)7\d{8}$/));
export const line = z
  .object({
    productId: id,
    variantId: id.nullish(),
    quantity: id.refine((n) => n <= 10000),
  })
  .strict();
export const delivery = z
  .object({
    fullName: field(120),
    zoneId: id,
    city: field(100),
    area: field(100),
    street: field(150),
    building: field(60),
    landmark: z.string().max(200).optional(),
    notes: z.string().max(500).optional(),
    extraPhone: z.union([mobile, z.literal("")]).optional(),
  })
  .strict();
export const quoteInput = z
  .object({
    items: z.array(line).min(1).max(100),
    couponCode: field(40).toUpperCase().optional(),
    zoneId: id.optional(),
  })
  .strict();
export const input = quoteInput
  .omit({ zoneId: true })
  .extend({
    shippingAddress: field(500),
    delivery: delivery.optional(),
    phone: mobile,
    paymentMethod: z.literal("COD").optional(),
    expectedTotal: z.number().nonnegative().optional(),
  });
export const fils = (n) => Math.round(n * 1000);
function reject(msg) {
  throw new HttpError(409, msg);
}
async function discountFor(tx, userId, code, sum) {
  if (!code) return { discount: 0 };
  const c = await tx.coupon.findUnique({ where: { code } });
  const now = new Date();
  if (
    !c?.active ||
    (c.starts && now < c.starts) ||
    (c.ends && now >= c.ends) ||
    sum < fils(c.minimum)
  )
    reject("الكوبون غير صالح لهذا الطلب");
  const where = { couponId: c.id, status: { not: "CANCELLED" } };
  if (
    (c.totalLimit && (await tx.order.count({ where })) >= c.totalLimit) ||
    (c.userLimit &&
      (await tx.order.count({ where: { ...where, userId } })) >= c.userLimit)
  )
    reject("تم بلوغ حد استخدام الكوبون");
  const discount =
    c.kind === "FIXED"
      ? fils(c.value)
      : Number((BigInt(sum) * BigInt(fils(c.value)) + 50000n) / 100000n);
  return {
    discount: Math.min(
      sum,
      discount,
      c.maximum == null ? sum : fils(c.maximum),
    ),
    couponId: c.id,
  };
}
export async function calculate(tx, userId, body, placing = false) {
  const grouped = new Map();
  for (const item of body.items) {
    const k = item.productId + ":" + (item.variantId || 0);
    grouped.set(k, {
      ...item,
      quantity: item.quantity + (grouped.get(k)?.quantity || 0),
    });
  }
  const products = await tx.product.findMany({
    where: { id: { in: body.items.map((i) => i.productId) } },
    include: { variants: true },
  });
  const lines = [];
  let sum = 0;
  for (const { productId, variantId, quantity } of grouped.values()) {
    const p = products.find((p) => p.id === productId);
    if (!p) throw new HttpError(404, "المنتج غير موجود");
    const v = p.variants.find((v) => v.id === variantId && v.isActive);
    if (!v && (p.variants.length || variantId))
      reject("اختر لونًا ومقاسًا متاحين");
    if ((v || p).stock < quantity) reject("المخزون غير كافٍ للمنتج " + p.title);
    const priceAtPurchase = v?.priceOverride ?? p.price;
    sum += fils(priceAtPurchase) * quantity;
    if (!Number.isSafeInteger(sum) || sum > 1e13)
      reject("قيمة الطلب أكبر من المسموح");
    lines.push({
      productId,
      variantId,
      quantity,
      priceAtPurchase,
      selectedSize: v?.size,
      selectedColor: v?.color,
      skuSnapshot: v?.sku,
      productTitleSnapshot: p.title,
      productImageSnapshot: v?.imageUrl || p.imageUrl,
    });
  }
  const { discount, couponId } = await discountFor(
    tx,
    userId,
    body.couponCode,
    sum,
  );
  const zoneId = body.delivery?.zoneId || body.zoneId;
  let fee = 0,
    governorate;
  if (zoneId) {
    const zone = await tx.shippingZone.findUnique({ where: { id: zoneId } });
    if (!zone?.isActive || zone.deliveryFee == null)
      reject("التوصيل غير متاح لهذه المحافظة");
    governorate = zone.governorate;
    if (
      zone.freeShippingThreshold == null ||
      sum - discount < fils(zone.freeShippingThreshold)
    )
      fee = fils(zone.deliveryFee);
  } else if (
    placing &&
    (process.env.ALLOW_LEGACY_CHECKOUT !== "true" ||
      (await tx.shippingZone.count({ where: { isActive: true } })))
  )
    reject("اختر محافظة متاحة للتوصيل");
  return {
    lines,
    governorate,
    totals: {
      subtotal: sum / 1000,
      shippingFee: fee / 1000,
      discountAmount: discount / 1000,
      total: (sum - discount + fee) / 1000,
      couponId,
      couponCode: body.couponCode,
    },
  };
}
export function purchase(userId, body, requestKey, include) {
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(body))
    .digest("hex");
  return db.$transaction(async (tx) => {
    if (requestKey) {
      const old = await tx.order.findUnique({ where: { requestKey }, include });
      if (old) {
        if (old.fingerprint !== fingerprint)
          reject("المفتاح مستخدم لطلب مختلف");
        return old;
      }
    }
    const { lines, totals, governorate } = await calculate(
      tx,
      userId,
      body,
      true,
    );
    if (
      body.expectedTotal != null &&
      fils(body.expectedTotal) !== fils(totals.total)
    )
      reject("تغيرت القيمة، راجع المجموع قبل التأكيد");
    for (const { productId, variantId, quantity } of lines) {
      const result = await (
        variantId ? tx.productVariant : tx.product
      ).updateMany({
        where: { id: variantId || productId, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });
      if (!result.count) reject("الكمية غير متاحة");
    }
    const { phone, shippingAddress, delivery } = body;
    return tx.order.create({
      data: {
        userId,
        requestKey,
        fingerprint,
        phone,
        shippingAddress,
        delivery: delivery && { ...delivery, governorate },
        ...totals,
        items: { create: lines },
      },
      include,
    });
  });
}
