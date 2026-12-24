import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcrypt";
import { db } from "./db.js";
import { admin, protect, session } from "./auth.js";
import { HttpError, id, field, paramId } from "./http.js";
import { amount, image, present } from "./products.js";
import { line, delivery, mobile, fils } from "./purchase.js";
export const manage = Router();
const text = z.string().trim().max(5000);
const link = image.or(z.literal(""));
const faqItem = z.object({ q: field(200), a: z.string().trim().max(2000).min(1) }).strict();
const settings = z
  .object({
    name: field(80),
    logo: link,
    phone: text,
    whatsapp: z.string().regex(/^\+?\d{0,16}$/),
    email: z.string().email().or(z.literal("")),
    instagram: link,
    facebook: link,
    tiktok: link,
    announcement: text,
    about: text,
    contact: text,
    shipping: text,
    returns: text,
    privacy: text,
    terms: text,
    faq: z.array(faqItem).max(50),
    headline: text,
    banners: z.array(link).max(8),
    categories: z.array(field(80)).max(100),
  })
  .partial()
  .strict();
manage.get("/store", async (req, res) =>
  res.json({
    settings:
      (await db.setting.findUnique({ where: { id: 1 } }))?.content || {},
    zones: await db.shippingZone.findMany({ where: { isActive: true } }),
  }),
);
manage.post("/contact", async (req, res) => {
  const data = z
    .object({
      name: field(100),
      email: field(254).email().toLowerCase(),
      phone: z.string().trim().max(30).optional().default(""),
      subject: field(120),
      body: field(5000),
      orderNumber: z.number().int().positive().max(2147483647).optional(),
    })
    .strict()
    .parse(req.body);
  const row = await db.contactMessage.create({ data: { ...data, phone: data.phone || null } });
  res.status(201).json({ id: row.id });
});
manage.use("/account", protect);
const basket = z
  .object({ cart: z.array(line).max(100), likes: z.array(id).max(1000) })
  .strict();
const addresses = z.array(delivery.extend({ phone: mobile })).max(30);
manage.get("/account", async (req, res) =>
  res.json(
    await db.user.findUniqueOrThrow({
      where: { id: req.user.id },
      select: { basket: true, addresses: true },
    }),
  ),
);
manage.put("/account", async (req, res) => {
  const data = z
    .object({ basket: basket.optional(), addresses: addresses.optional() })
    .strict()
    .parse(req.body);
  await db.user.update({ where: { id: req.user.id }, data });
  res.sendStatus(204);
});
manage.put("/account/profile", async (req, res) => {
  const { current, password, ...data } = z
    .object({
      name: field(100).optional(),
      avatarUrl: link.optional(),
      email: field(254).email().toLowerCase().optional(),
      current: z.string().max(100).optional(),
      password: z
        .string()
        .min(8)
        .refine((v) => Buffer.byteLength(v) <= 72)
        .optional(),
    })
    .strict()
    .parse(req.body);
  const where = { id: req.user.id };
  const old = await db.user.findUniqueOrThrow({ where });
  if (password || (data.email && data.email !== old.email)) {
    if (
      !old.password ||
      !current ||
      !(await bcrypt.compare(current, old.password))
    )
      throw new HttpError(400, "تحقق من كلمة المرور الحالية للحساب المحلي");
    if (password) data.password = await bcrypt.hash(password, 12);
    data.version = { increment: 1 };
  }
  const { id, name, email, avatarUrl, role, authProvider, active, version } =
    await db.user.update({ where: { ...where, version: old.version }, data });
  res.json(
    session({
      id,
      name,
      email,
      avatarUrl,
      role,
      authProvider,
      active,
      version,
    }),
  );
});
manage.use("/admin", protect, admin);
manage.put("/admin/settings", async (req, res) => {
  const content = settings.parse(req.body);
  res.json(
    await db.setting.upsert({
      where: { id: 1 },
      create: { id: 1, content },
      update: { content },
    }),
  );
});
manage.post("/admin/category", async (req, res) => {
  const { from, to } = z
    .object({ from: field(80), to: field(80) })
    .parse(req.body);
  res.json(
    await db.product.updateMany({
      where: { category: from },
      data: { category: to },
    }),
  );
});
const key = (req) => ({ id: paramId.parse(req.params.id) });
manage.get("/admin/zones", async (req, res) =>
  res.json(await db.shippingZone.findMany({ orderBy: { id: "asc" } })),
);
manage.put("/admin/zones/:id", async (req, res) => {
  const data = z
    .object({
      deliveryFee: amount.nullable(),
      estimatedDelivery: text,
      isActive: z.boolean(),
      freeShippingThreshold: amount.nullable(),
    })
    .strict()
    .refine((v) => !v.isActive || v.deliveryFee != null)
    .parse(req.body);
  res.json(await db.shippingZone.update({ where: key(req), data }));
});
const coupon = z
  .object({
    code: field(40).toUpperCase(),
    kind: z.enum(["FIXED", "PERCENT"]),
    value: amount.refine((v) => v > 0),
    minimum: amount.default(0),
    maximum: amount.nullish(),
    starts: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullish(),
    ends: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullish(),
    totalLimit: id.nullish(),
    userLimit: id.nullish(),
    active: z.boolean().default(true),
  })
  .strict()
  .refine(
    (v) =>
      (v.kind !== "PERCENT" || v.value <= 100) &&
      (!v.starts || !v.ends || v.starts < v.ends),
  );
manage.get("/admin/coupons", async (req, res) =>
  res.json(
    await db.coupon.findMany({
      include: { orders: { select: { id: true, status: true } } },
    }),
  ),
);
manage.post("/admin/coupons", async (req, res) =>
  res
    .status(201)
    .json(await db.coupon.create({ data: coupon.parse(req.body) })),
);
manage.put("/admin/coupons/:id", async (req, res) =>
  res.json(
    await db.coupon.update({ where: key(req), data: coupon.parse(req.body) }),
  ),
);
manage.get("/admin/customers", async (req, res) => {
  const q = z
    .string()
    .max(254)
    .parse(req.query.q || "");
  res.json(
    await db.user.findMany({
      where: { OR: [{ name: { contains: q } }, { email: { contains: q } }] },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        avatarUrl: true,
        authProvider: true,
        role: true,
        active: true,
        orders: {
          select: { id: true, total: true, paymentStatus: true, status: true },
        },
      },
      orderBy: { id: "desc" },
    }),
  );
});
manage.patch("/admin/customers/:id", async (req, res) => {
  const where = key(req),
    active = z.boolean().parse(req.body?.active);
  if (where.id === req.user.id)
    throw new HttpError(409, "لا يمكنك تعطيل حسابك");
  await db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where });
    if (
      !active &&
      u.role === "ADMIN" &&
      (await tx.user.count({ where: { role: "ADMIN", active: true } })) <= 1
    )
      throw new HttpError(409, "يجب إبقاء مدير نشط");
    await tx.user.update({
      where,
      data: { active, version: { increment: 1 } },
    });
  });
  res.sendStatus(204);
});
manage.get("/admin/logs", async (req, res) =>
  res.json(await db.audit.findMany({ orderBy: { id: "desc" }, take: 500 })),
);
manage.get("/admin/messages", async (req, res) =>
  res.json(await db.contactMessage.findMany({ orderBy: { id: "desc" }, take: 500 })),
);
manage.patch("/admin/messages/:id", async (req, res) => {
  const state = z.enum(["NEW","READ","REPLIED","CLOSED"]).parse(req.body?.state);
  res.json(await db.contactMessage.update({ where: { id: paramId.parse(req.params.id) }, data: { state } }));
});
manage.get("/admin/stats", async (req, res) => {
  const [products, customers, orders, top] = await db.$transaction([
    db.product.findMany({
      select: {
        id: true,
        title: true,
        stock: true,
        price: true,
        variants: {
          select: { stock: true, priceOverride: true, isActive: true },
        },
      },
    }),
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.order.findMany({
      select: {
        status: true,
        paymentStatus: true,
        createdAt: true,
        total: true,
      },
    }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: "DELIVERED" } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
  ]);
  const stock = products.map(present);
  const counts = {},
    daily = {};
  const localDate = (date) =>
    date.toLocaleDateString("sv-SE", { timeZone: "Asia/Amman" });
  const today = localDate(new Date());
  let newOrders = 0,
    todayPaid = 0;
  let paid = 0,
    refunded = 0;
  for (const o of orders) {
    if (localDate(o.createdAt) === today) newOrders++;
    counts[o.status] = (counts[o.status] || 0) + 1;
    if (o.paymentStatus === "REFUNDED") refunded += fils(o.total);
    if (o.paymentStatus === "PAID") {
      paid += fils(o.total);
      if (localDate(o.createdAt) === today) todayPaid += fils(o.total);
      const date = o.createdAt.toLocaleDateString("sv-SE", {
        timeZone: "Asia/Amman",
      });
      daily[date] = (daily[date] || 0) + fils(o.total);
    }
  }
  res.json({
    customers,
    units: stock.reduce((sum, p) => sum + p.stock, 0),
    todayPaid,
    newOrders,
    products: products.length,
    orders: orders.length,
    low: stock.filter((p) => p.stock > 0 && p.stock <= 5).length,
    out: stock.filter((p) => !p.stock).length,
    counts,
    daily,
    paid,
    refunded,
    top: top.map((t) => ({
      title: products.find((p) => p.id === t.productId)?.title,
      n: t._sum.quantity,
    })),
  });
});
