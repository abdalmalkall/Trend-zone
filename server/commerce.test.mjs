import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
export async function commerce({ call, product, token, admin, db }) {
  const upload = async (data, expected = 201, auth = admin) => {
    const r = await fetch(process.env.VITE_API_URL + "/media", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + auth,
        "Content-Type": "image/webp",
      },
      body: data,
    });
    assert.equal(r.status, expected);
    return r.json();
  };
  await upload("not an image", 400);
  await upload("x", 403, token);
  const images = await Promise.all(
    ["a0", "a1"].map((f) =>
      upload(readFileSync("server/images/" + f + ".webp")),
    ),
  );
  const variants = images.map(({ url }, i) => ({
    color: ["أسود", "أبيض"][i],
    size: i ? "XL" : "M",
    sku: "ST-" + i,
    colorHex: i ? "#ffffff" : "#111111",
    stock: i + 1,
    priceOverride: 10,
    imageUrl: url,
  }));
  const body = {
    ...product,
    title: "تيشيرت قطني",
    price: 12,
    originalPrice: 15,
    imageUrl: images[0].url,
    gallery: images.map(({ url }) => ({ url })),
    variants,
  };
  const { product: p } = await call("/products", body, 201, admin);
  assert.equal(p.stock, 3);
  await call("/products", body, 409, admin);
  await call(
    "/media/" + images[0].url.split("/").pop().split(".")[0],
    undefined,
    409,
    admin,
    "DELETE",
  );
  assert.equal(
    (await call("/products?size=M&sale=true&min=9&max=11&available=true"))
      .total,
    1,
  );
  const zones = await call("/admin/zones", undefined, 200, admin);
  assert.equal(zones.length, 12);
  const zoneId = zones[0].id;
  const shipping = {
    deliveryFee: 2.5,
    freeShippingThreshold: 20,
    isActive: true,
    estimatedDelivery: "يومان",
  };
  await call("/admin/zones/" + zoneId, shipping, 200, admin, "PUT");
  const delivery = {
    zoneId,
    fullName: "عميل",
    city: "عمان",
    area: "المدينة",
    street: "شارع",
    building: "1",
  };
  const coupon = {
    code: "SAVE",
    kind: "PERCENT",
    value: 20,
    totalLimit: 1,
    userLimit: 1,
    maximum: 1.5,
  };
  await call("/admin/coupons", coupon, 201, admin);
  await call(
    "/admin/coupons",
    { ...coupon, code: "OLD", ends: "2000-01-01T00:00:00.000Z" },
    201,
    admin,
  );
  await call(
    "/admin/coupons",
    { code: "BIG", kind: "FIXED", value: 200 },
    201,
    admin,
  );
  const items = p.variants.map((v) => ({
    productId: p.id,
    variantId: v.id,
    quantity: 1,
  }));
  const base = {
    phone: "0790000000",
    shippingAddress: "عمان",
    delivery,
    items,
    paymentMethod: "COD",
  };
  await call(
    "/orders",
    { ...base, items: [{ productId: p.id, quantity: 1 }] },
    409,
    token,
  );
  await call("/orders", { ...base, couponCode: "INVALID" }, 409, token);
  await call("/orders", { ...base, expectedTotal: 19 }, 409, token);
  await call("/orders", { ...base, couponCode: "OLD" }, 409, token);
  await call(
    "/orders",
    { ...base, delivery: { ...delivery, zoneId: zones[1].id } },
    409,
    token,
  );
  await call("/orders", { ...base, delivery: undefined }, 409, token);
  const quote = await call(
    "/orders/quote",
    { items, couponCode: "BIG", zoneId },
    200,
    token,
  );
  assert.equal(quote.total, 2.5);
  const post = (delta) => call("/orders", { ...base, ...delta }, 201, token);
  const both = (await post({})).order;
  assert.equal(both.shippingFee, 0);
  assert.equal(both.items.length, 2);
  assert.equal(both.paymentStatus, "UNPAID");
  assert.equal((await call("/products/" + p.id)).product.stock, 1);
  await call("/orders/" + both.id + "/cancel", {}, 404, admin);
  await call("/orders/" + both.id + "/cancel", {}, 200, token);
  const race = async (delta) => {
    const attempts = await Promise.allSettled([post(delta), post(delta)]);
    assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
    assert.match(
      attempts.find((x) => x.status === "rejected").reason.message,
      /409|503/,
    );
    return attempts.find((x) => x.status === "fulfilled").value.order;
  };
  const x = await race({ items: [items[0]] });
  assert.equal(x.items[0].selectedSize, "M");
  assert.equal((await call("/products/" + p.id)).product.variants[0].stock, 0);
  await call("/orders/" + x.id + "/cancel", {}, 200, token);
  const y = await race({ items: [items[1]], couponCode: "SAVE" });
  assert.equal(y.total, 11);
  assert.equal(y.discountAmount, 1.5);
  await call(
    "/orders/" + y.id + "/payment",
    { paymentStatus: "PAID" },
    200,
    admin,
    "PATCH",
  );
  await call(
    "/orders/" + y.id + "/status",
    { status: "DELIVERED" },
    200,
    admin,
    "PATCH",
  );
  await call("/orders/" + y.id + "/cancel", {}, 409, token);
  assert.equal((await call("/admin/stats", undefined, 200, admin)).paid, 11000);
  await call("/admin/customers", undefined, 403, token);
  const me = (await call("/auth/me", undefined, 200, token)).user;
  await call(
    "/account",
    { basket: { cart: items, likes: [p.id] } },
    204,
    token,
    "PUT",
  );
  assert.equal((await call("/account", undefined, 200, admin)).basket, null);
  for (const active of [false, true]) {
    await call("/admin/customers/" + me.id, { active }, 204, admin, "PATCH");
    await call("/auth/me", undefined, 401, token);
  }
  assert.equal(await db.productVariant.count(), 2);
  const photo = await upload(readFileSync("server/images/b2.webp"));
  await call(
    "/media/" + photo.url.split("/").pop().split(".")[0],
    undefined,
    204,
    admin,
    "DELETE",
  );
  const adminUser = (await call("/auth/me", undefined, 200, admin)).user;
  await call(
    "/admin/customers/" + adminUser.id,
    { active: false },
    409,
    admin,
    "PATCH",
  );
  const settings = { name: "زون ترند", announcement: "الدفع عند الاستلام" };
  await call("/admin/settings", settings, 200, admin, "PUT");
  assert.equal((await call("/store")).settings.name, settings.name);
  await call("/admin/settings", { name: "زون ترند" }, 200, admin, "PUT");
  assert.ok((await call("/admin/logs", undefined, 200, admin)).length);

  const result = await call(
    "/orders?page=1&order=" + y.id,
    undefined,
    200,
    admin,
  );
  assert.equal(result.total, 1);
  assert.equal(result.orders[0].items[0].selectedColor, "أبيض");
  assert.equal(
    (
      await call(
        "/orders/my-orders?page=1&order=" + y.id,
        undefined,
        200,
        admin,
      )
    ).total,
    0,
  );
  return p;
}
