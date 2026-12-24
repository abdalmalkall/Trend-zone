import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db.js";
import { protect, admin } from "./auth.js";
import { HttpError, field, id, paramId } from "./http.js";
export const products = Router();
export const image = field(2048)
  .url()
  .regex(/^https?:\/\//i);
export const amount = z
  .number()
  .min(0)
  .max(1000000)
  .refine((n) => Math.round(n * 1000) / 1000 === n);
const price = amount.refine((n) => n > 0),
  stock = z.number().int().min(0).max(10000000);
const variant = z
  .object({
    id: id.optional(),
    size: field(24).toUpperCase(),
    color: field(50).toLowerCase(),
    colorHex: z.string().regex(/^#[0-9a-f]{6}$/i),
    sku: field(80).toUpperCase(),
    stock,
    priceOverride: price.nullish(),
    imageUrl: image.nullish(),
    isActive: z.boolean().default(true),
  })
  .strict();
const schema = z
  .object({
    title: field(200),
    description: field(5000),
    category: field(80),
    imageUrl: image,
    price,
    stock: stock.default(0),
    featured: z.boolean().optional(),
    originalPrice: price.nullish(),
    gallery: z
      .array(
        z.object({ url: image, color: z.string().trim().max(50).default("") }),
      )
      .max(25)
      .optional(),
    material: z.string().max(500).optional(),
    care: z.string().max(1500).optional(),
    sizeGuide: z.string().max(1500).optional(),
    variants: z.array(variant).max(150).optional(),
  })
  .strict();
const include = { variants: { orderBy: { id: "asc" } } };
export function present(p) {
  if (!p.variants?.length) return p;
  const active = p.variants.filter((v) => v.isActive);
  return {
    ...p,
    stock: active.reduce((n, v) => n + v.stock, 0),
    fromPrice: active.length
      ? Math.min(...active.map((v) => v.priceOverride ?? p.price))
      : p.price,
  };
}
const flag = z
  .enum(["true", "false"])
  .optional()
  .transform((v) => v === "true");
const query = z
  .object({
    search: z.string().trim().max(200).default(""),
    category: z.string().max(80).optional(),
    size: z.string().max(24).optional(),
    color: z.string().max(50).optional(),
    min: z.coerce.number().nonnegative().optional(),
    max: z.coerce.number().nonnegative().optional(),
    available: flag,
    sale: flag,
    featured: flag,
    best: flag,
    sort: z.enum(["new", "asc", "desc", "sold"]).default("new"),
    page: paramId.default(1).refine((n) => n <= 1000000),
    limit: paramId.default(12).refine((n) => n <= 100),
  })
  .strict();
products.get("/", async (req, res) => {
  const q = query.parse(req.query),
    { page, limit } = q;
  const sql = Prisma.sql;
  const sort = {
    new: sql`id DESC`,
    asc: sql`cost ASC,id DESC`,
    desc: sql`cost DESC,id DESC`,
    sold: sql`sold DESC,id DESC`,
  }[q.sort];
  const conditions = [sql`1=1`];
  if (q.search)
    conditions.push(
      sql`(instr(lower(p.title),lower(${q.search})) OR instr(lower(p.description),lower(${q.search})))`,
    );
  if (q.category) conditions.push(sql`p.category=${q.category}`);
  if (q.featured) conditions.push(sql`p.featured=1`);
  if (q.size) conditions.push(sql`v.size=${q.size}`);
  if (q.color) conditions.push(sql`v.color=${q.color}`);
  if (q.available || q.size || q.color)
    conditions.push(sql`COALESCE(v.stock,p.stock)>0`);
  if (q.min != null)
    conditions.push(sql`COALESCE(v.priceOverride,p.price)>=${q.min}`);
  if (q.max != null)
    conditions.push(sql`COALESCE(v.priceOverride,p.price)<=${q.max}`);
  if (q.sale)
    conditions.push(sql`p.originalPrice>COALESCE(v.priceOverride,p.price)`);
  const sales =
    q.sort === "sold" || q.best
      ? sql`(SELECT SUM(i.quantity) FROM OrderItem i JOIN "Order" o ON o.id=i.orderId WHERE i.productId=p.id AND o.status='DELIVERED')`
      : sql`0`;
  const filtered = sql`SELECT p.id, MIN(COALESCE(v.priceOverride,p.price)) cost,${sales} sold FROM Product p LEFT JOIN ProductVariant v ON v.productId=p.id AND v.isActive=1 WHERE ${Prisma.join(conditions, " AND ")} GROUP BY p.id ${q.best ? sql`HAVING sold>0` : Prisma.empty}`;
  const [ids, [count]] = await db.$transaction([
    db.$queryRaw`SELECT id,cost FROM (${filtered}) ORDER BY ${sort} LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
    db.$queryRaw`SELECT COUNT(*) n FROM (${filtered})`,
  ]);
  const keys = ids.map((r) => Number(r.id)),
    total = Number(count.n);
  const rows = await db.product.findMany({
    where: { id: { in: keys } },
    include,
  });
  res.json({
    products: rows
      .sort((a, b) => keys.indexOf(a.id) - keys.indexOf(b.id))
      .map((p) => ({
        ...present(p),
        fromPrice: Number(ids[keys.indexOf(p.id)].cost),
      })),
    page,
    total,
    totalPages: Math.ceil(total / limit),
  });
});
products.get("/categories", async (req, res) => {
  const categories = (
    await db.product.groupBy({ by: ["category"], orderBy: { category: "asc" } })
  ).map((p) => p.category);
  const options = await db.productVariant.groupBy({
    by: ["size", "color"],
    where: { isActive: true },
  });
  res.json({
    categories,
    sizes: [...new Set(options.map((v) => v.size))],
    colors: [...new Set(options.map((v) => v.color))],
  });
});
products.post("/lookup", async (req, res) =>
  res.json({
    products: (
      await db.product.findMany({
        where: { id: { in: z.array(id).max(100).parse(req.body) } },
        include,
      })
    ).map(present),
  }),
);
products.get("/:id", async (req, res) =>
  res.json({
    product: present(
      await db.product.findUniqueOrThrow({
        where: { id: paramId.parse(req.params.id) },
        include,
      }),
    ),
  }),
);
async function save(req, res) {
  const key = req.params.id && paramId.parse(req.params.id);
  const { variants, expectedStock, expectedVariants, ...data } = (
    key
      ? schema.partial().extend({
          expectedStock: z.number().int().optional(),
          expectedVariants: z.array(z.object({ id, stock })).optional(),
        })
      : schema
  ).parse(req.body);
  const row = await db.$transaction(async (tx) => {
    const old = key
      ? await tx.product.findUniqueOrThrow({ where: { id: key }, include })
      : null;
    if (
      old &&
      ((expectedStock != null && present(old).stock !== expectedStock) ||
        expectedVariants?.some(
          (v) =>
            !old.variants.some((x) => v.id === x.id && v.stock === x.stock),
        ))
    )
      throw new HttpError(409, "تغير المخزون، أعد فتح المنتج");
    if (
      (data.originalPrice === undefined
        ? old?.originalPrice
        : data.originalPrice) <= (data.price ?? old?.price) &&
      (data.originalPrice === undefined
        ? old?.originalPrice
        : data.originalPrice) != null
    )
      throw new HttpError(400, "السعر الأصلي يجب أن يكون أعلى");
    if (
      variants?.length &&
      old &&
      !old.variants.length &&
      (await tx.orderItem.count({
        where: {
          productId: key,
          order: { status: { notIn: ["DELIVERED", "CANCELLED"] } },
        },
      }))
    )
      throw new HttpError(
        409,
        "أكمل الطلبات المفتوحة قبل التحويل إلى مخزون المقاسات",
      );
    if (old?.variants.length || variants?.length) data.stock = 0;
    if (
      variants &&
      old?.variants.some((v) => !variants.some((x) => x.id === v.id))
    )
      throw new HttpError(409, "عطّل الخيار بدلاً من حذفه");
    if (
      variants &&
      new Set(variants.map((v) => v.size + ":" + v.color)).size !==
        variants.length
    )
      throw new HttpError(409, "المقاس واللون مكرران");
    if (
      variants &&
      new Set(variants.map((v) => v.id || v.sku)).size !== variants.length
    )
      throw new HttpError(409, "خيار مكرر");
    const p = key
      ? await tx.product.update({ where: { id: key }, data })
      : await tx.product.create({ data });
    for (const { id, ...v } of variants || []) {
      if (id) {
        if (!old?.variants.some((x) => x.id === id))
          throw new HttpError(400, "الخيار غير تابع للمنتج");
        await tx.productVariant.update({
          where: { id, productId: p.id },
          data: v,
        });
      } else
        await tx.productVariant.create({ data: { ...v, productId: p.id } });
    }
    return tx.product.findUniqueOrThrow({ where: { id: p.id }, include });
  });
  res.status(key ? 200 : 201).json({ product: present(row) });
}
products.post("/", protect, admin, save);
products.put("/:id", protect, admin, save);
products.delete("/:id", protect, admin, async (req, res) => {
  await db.product.delete({ where: { id: paramId.parse(req.params.id) } });
  res.sendStatus(204);
});
