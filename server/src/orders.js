import { purchase, input, quoteInput, calculate } from "./purchase.js";
import { Router } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { protect, admin } from "./auth.js";
import { HttpError, field, id, paramId } from "./http.js";

export const orders = Router();
orders.use((req, res, next) => {
  const json = res.json.bind(res);
  res.json = (data) => {
    for (const row of data?.orders || [data?.order])
      if (row) {
        delete row.requestKey;
        delete row.fingerprint;
      }
    return json(data);
  };
  next();
});
orders.use(protect);
const update = z
  .object({
    status: z.enum([
      "PENDING",
      "PAID",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ]),
  })
  .strict();
orders.post("/quote", async (req, res) =>
  res.json(
    (
      await db.$transaction((tx) =>
        calculate(tx, req.user.id, quoteInput.parse(req.body)),
      )
    ).totals,
  ),
);
orders.patch("/:id/payment", admin, async (req, res) => {
  const paymentStatus = z
    .enum(["PAID", "REFUNDED"])
    .parse(req.body?.paymentStatus);
  const where = {
    id: paramId.parse(req.params.id),
    paymentStatus: paymentStatus === "PAID" ? "UNPAID" : "PAID",
    ...(paymentStatus === "PAID" ? { status: { not: "CANCELLED" } } : {}),
  };
  const result = await db.order.updateMany({ where, data: { paymentStatus } });
  if (!result.count) throw new HttpError(409, "تغيير حالة الدفع غير متاح");
  res.json({ paymentStatus });
});
const include = {
  items: { include: { product: true }, orderBy: { id: "asc" } },
};
const list = { include, orderBy: { id: "desc" } };

orders.post("/", async (req, res) => {
  const body = input.parse(req.body);
  const key = req.get("Idempotency-Key");
  const requestKey = key ? req.user.id + ":" + field(100).parse(key) : null;
  const order = await purchase(req.user.id, body, requestKey, include);
  res.status(201).json({ order });
});

async function listOrders(req, res, where) {
  const { page, status, order } = z
    .object({
      page: paramId.refine((n) => n <= 1000000).optional(),
      status: update.shape.status.optional(),
      order: paramId.optional(),
    })
    .parse(req.query);
  const filter = { ...where, status, id: order };
  const [rows, total] = await db.$transaction([
    db.order.findMany({
      ...list,
      where: filter,
      ...(page ? { take: 12, skip: (page - 1) * 12 } : {}),
    }),
    db.order.count({ where: filter }),
  ]);
  res.json({ orders: rows, total });
}
orders.get("/my-orders", (req, res) =>
  listOrders(req, res, { userId: req.user.id }),
);
orders.get("/", admin, (req, res) => listOrders(req, res, {}));
orders.patch("/:id/status", admin, transition);
orders.post("/:id/cancel", async (req, res) => {
  req.body = { status: "CANCELLED" };
  await transition(req, res, true);
});
async function transition(req, res, own = false) {
  const where = { id: paramId.parse(req.params.id) };
  const { status } = update.parse(req.body);
  const order = await db.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where,
      include: { items: true },
    });
    if (!current || (own === true && current.userId !== req.user.id))
      throw new HttpError(404, "الطلب غير موجود");
    if (
      own === true &&
      !["PENDING", "CONFIRMED", "PROCESSING", "CANCELLED"].includes(
        current.status,
      )
    )
      throw new HttpError(409, "تعذر الإلغاء بعد الشحن");
    if (current.status === "DELIVERED" && status !== current.status)
      throw new HttpError(409, "تم التسليم بالفعل");
    if (current.status === "CANCELLED" && status !== "CANCELLED") {
      throw new HttpError(409, "لا يمكن إعادة فتح طلب ملغى");
    }
    if (
      current.status === "SHIPPED" &&
      !["SHIPPED", "CANCELLED", "DELIVERED"].includes(status)
    )
      throw new HttpError(409, "لا يمكن إعادة طلب تم شحنه إلى التجهيز");
    if (current.status !== status) {
      const changed = await tx.order.updateMany({
        where: { ...where, status: current.status },
        data: { status },
      });
      if (!changed.count)
        throw new HttpError(409, "تغيرت حالة الطلب، حدّث البيانات");
      if (status === "CANCELLED") {
        for (const item of current.items) {
          await (item.variantId ? tx.productVariant : tx.product).update({
            where: { id: item.variantId || item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
    }
    return tx.order.findUniqueOrThrow({ where, include });
  });
  res.json({ order });
}
orders.get("/summary", admin, async (req, res) => {
  const [total, low, stats] = await db.$transaction([
    db.product.count(),
    db.$queryRaw`SELECT COUNT(*) n FROM Product p WHERE COALESCE((SELECT SUM(CASE WHEN isActive=1 THEN stock ELSE 0 END) FROM ProductVariant WHERE productId=p.id),p.stock)<=5`,
    db.$queryRaw`SELECT status, COUNT(*) as n, SUM(CAST(ROUND(total*1000) AS INTEGER)) as fils FROM "Order" GROUP BY status`,
  ]);
  const groups = Object.fromEntries(
    stats.map((r) => [r.status, { count: Number(r.n), fils: Number(r.fils) }]),
  );
  res.json({
    groups,
    total,
    low: Number(low[0].n),
    count: stats.reduce((n, r) => n + Number(r.n), 0),
  });
});
