import { commerce } from "./commerce.test.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import jwt from "jsonwebtoken";
import { chromium } from "playwright";
import chrome from "@sparticuz/chromium";
import { createServer } from "../client/node_modules/vite/dist/node/index.js";
const temp = mkdtempSync(resolve("server/qa-"));
const rand = () => randomBytes(32).toString("hex");
const password = rand(),
  email = "customer@example.org";
Object.assign(process.env, {
  UPLOAD_DIR: temp + "/uploads",
  ALLOW_LEGACY_CHECKOUT: "true",
  DATABASE_URL: "file:" + temp + "/test.db",
  JWT_SECRET: rand(),
  ADMIN_PASSWORD: rand(),
  ADMIN_EMAIL: "manager@example.org",
  FIREBASE_PROJECT_ID: "",
  CLIENT_URL: "http://127.0.0.1:15173",
  IMAGE_ORIGIN: "http://127.0.0.1:15000",
  VITE_API_URL: "http://127.0.0.1:15000/api",
  VITE_FIREBASE_API_KEY: "",
});
let db, server, vite, browser;
try {
  writeFileSync(temp + "/test.db", "");
  execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
    cwd: "server",
  });
  execFileSync("node_modules/.bin/prisma", ["migrate", "status"], {
    cwd: "server",
  });
  execFileSync(
    "node_modules/.bin/prisma",
    [
      "migrate",
      "diff",
      "--from-schema-datasource",
      "prisma/schema.prisma",
      "--to-schema-datamodel",
      "prisma/schema.prisma",
      "--exit-code",
    ],
    { cwd: "server" },
  );
  const seed = () =>
    execFileSync(process.execPath, ["prisma/seed.js"], { cwd: "server" });
  seed();
  seed();
  const { app } = await import("./src/app.js");
  db = (await import("./src/db.js")).db;
  const { googleSession } = await import("./src/auth.js");
  const claims = { uid: "verified-test", email: "new@example.org" };
  await assert.rejects(
    googleSession({ ...claims, email: process.env.ADMIN_EMAIL }),
    { status: 409 },
  );
  const created = await googleSession(claims);
  assert.equal(created.user.role, "CUSTOMER");
  assert.equal(created.user.id, (await googleSession(claims)).user.id);
  assert.equal(
    (await db.user.findUnique({ where: { firebaseUid: claims.uid } })).password,
    null,
  );
  const { verifyGoogle } = await import("./src/firebase.js");
  for (const code of ["auth/id-token-expired", "auth/argument-error"])
    await assert.rejects(
      verifyGoogle("bad", {
        verifyIdToken() {
          throw { code };
        },
      }),
      { status: 401 },
    );
  for (const email_verified of [true, false])
    await assert.rejects(
      verifyGoogle("bad", {
        verifyIdToken: () => ({
          email_verified,
          email,
          uid: "x",
          firebase: {
            sign_in_provider: email_verified ? "password" : "google.com",
          },
        }),
      }),
      { status: 403 },
    );
  server = app.listen(15000, "127.0.0.1");
  await new Promise((ok, fail) =>
    server.once("listening", ok).once("error", fail),
  );
  let checks = 0;
  async function call(
    path,
    body,
    expected = 200,
    token,
    method = body ? "POST" : "GET",
    key,
  ) {
    const res = await fetch(process.env.VITE_API_URL + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: "Bearer " + token }),
        ...(key && { "Idempotency-Key": key }),
      },
      body: JSON.stringify(body),
    });
    const data = res.status === 204 ? {} : await res.json();
    assert.equal(res.status, expected, path + " " + res.status);
    assert(!JSON.stringify(data).includes('"password"'));
    checks++;
    return data;
  }
  const credentials = { email, password },
    user = { ...credentials, name: "عميل" };
  const { token } = await call("/auth/register", user, 201);
  await call("/auth/register", { ...user, email: email.toUpperCase() }, 409);
  for (const bad of [{ email: "x" }, { password: "short" }, { role: "ADMIN" }])
    await call("/auth/register", { ...user, ...bad }, 400);
  await call("/auth/login", credentials);
  await call("/auth/login", { email, password: rand() }, 401);
  await db.user.create({
    data: {
      email: "g@example.org",
      name: "G",
      authProvider: "GOOGLE",
      firebaseUid: "g",
    },
  });
  await call("/auth/login", { email: "g@example.org", password }, 400);
  await call("/auth/google", { idToken: "bad" }, 503);
  await call("/auth/me", undefined, 401);
  await call(
    "/auth/me",
    undefined,
    401,
    jwt.sign({ sub: "1" }, process.env.JWT_SECRET, { expiresIn: -1 }),
  );
  await call("/auth/me", undefined, 200, token);
  const admin = (
    await call("/auth/login", {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    })
  ).token;
  const P = "/products",
    O = "/orders";
  await call(O, undefined, 403, token);
  assert.equal((await call(P + "?limit=2&page=2")).totalPages, 4);
  const product = {
    title: "قميص اختبار",
    description: "قطن",
    category: "رجالي",
    imageUrl: process.env.IMAGE_ORIGIN + "/images/a0.webp",
    price: 1.123,
    stock: 2,
  };
  await call(P, product, 403, token);
  await call(P, { ...product, stock: -1 }, 400, admin);
  const add = async () => (await call(P, product, 201, admin)).product.id;
  const id = await add(),
    other = await add();
  assert.equal((await call(P + "?search=اختبار&category=رجالي")).total, 2);
  await call(P + "/" + other, { stock: 1 }, 200, admin, "PUT");
  const stock = async () => (await call(P + "/" + id)).product.stock;
  const line = { productId: id, quantity: 1 },
    order = {
      items: [line, line],
      shippingAddress: "عمان",
      phone: "+962790000000",
    };
  for (const bad of [{ quantity: 0 }, { price: 1 }])
    await call(O, { ...order, items: [{ ...line, ...bad }] }, 400, token);
  await call(O, { ...order, phone: "12345678" }, 400, token);
  await call(
    O,
    { ...order, items: [line, { productId: other, quantity: 2 }] },
    409,
    token,
  );
  assert.equal(await stock(), 2);
  await call(P + "/" + other, undefined, 204, admin, "DELETE");
  const buy = () => call(O, order, 201, token, "POST", "same");
  const first = (await buy()).order;
  assert.equal(first.total, 2.246);
  assert.equal((await buy()).order.id, first.id);
  assert.equal(await stock(), 0);
  await call(P + "/" + id, undefined, 409, admin, "DELETE");
  assert.equal(
    (await call(O + "/my-orders", undefined, 200, admin)).orders.length,
    0,
  );
  const status = (status, code = 200) =>
    call(O + "/" + first.id + "/status", { status }, code, admin, "PATCH");
  await status("SHIPPED");
  await status("CANCELLED");
  await status("CANCELLED");
  await status("PAID", 409);
  assert.equal(await stock(), 2);
  const races = await Promise.allSettled(
    [1, 2].map(() => call(O, order, 201, token)),
  );
  assert.equal(races.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(
    races.find((x) => x.status === "rejected").reason.message,
    /409|503/,
  );
  assert.equal(await stock(), 0);
  await call(O + "/summary", undefined, 200, admin);
  const optionProduct = await commerce({ call, product, token, admin, db });
  console.log(checks, "HTTP checks passed + concurrency and Google validation");
  vite = await createServer({
    root: resolve("client"),
    server: { host: "127.0.0.1", port: 15173, strictPort: true },
  });
  await vite.listen();
  browser = await chromium.launch({
    executablePath: await chrome.executablePath(),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("net::ERR_FAILED"))
      errors.push("console error");
  });
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status());
  });
  const go = (path) => page.goto(process.env.CLIENT_URL + path);
  const see = (t) => page.getByText(t, { exact: true }).first().waitFor();
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  const fill = (n, v) => page.locator("[name=" + n + "]").fill(v);
  const icon = (n) => page.getByLabel(n, { exact: true }).first().click();
  mkdirSync("screenshots", { recursive: true });
  async function snap(name, width) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 970 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(280);
    await page.screenshot({
      path: "screenshots/" + name + "-" + width + ".png",
    });
  }
  async function sizes() {
    for (const width of [360, 390, 430, 768, 1024, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () =>
            document.dir === "rtl" &&
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("button")].every(
              (b) =>
                b.getBoundingClientRect().right <= innerWidth + 1 &&
                b.getBoundingClientRect().left >= -1,
            ),
        ),
        page.url() + " " + width,
      );
    }
  }
  await go("/");
  await page.waitForSelector("article img");
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = "eager";
        return img.decode();
      }),
    );
  });
  await see(product.title);
  await sizes();
  await snap("store", 1440);
  await snap("store", 390);
  await click("تصفية");
  await page.locator("select[name=size]").selectOption("XL");
  await click("عرض النتائج");
  await see(optionProduct.title);
  await click("مسح الكل");
  await see(product.title);
  await page.setViewportSize({ width: 1366, height: 900 });
  await fill("term", "كتّان");
  await icon("تنفيذ البحث");
  await see("قميص كتّان");
  await page.locator(".chips").getByText("نسائي").click();
  await click("قميص كتّان");
  await see("أضف للسلة");
  await sizes();
  await page.locator(".like").first().click();
  await click("أضف للسلة");
  await icon("المفضلة");
  await see("قميص كتّان");
  await icon("السلة");
  await click("عرض السلة");
  await icon("زيادة الكمية");
  await page.reload();
  await see("2");
  await sizes();
  await icon("تقليل الكمية");
  await icon("حذف");
  await see("سلتك فارغة");
  await go("/favorites");
  await icon("إضافة قميص كتّان");
  await go("/products/" + optionProduct.id);
  await click("أسود");
  await click("M");
  await snap("product", 390);
  await page.locator(".choices").first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 260));
  await snap("choices", 390);
  await click("أضف للسلة");
  await click("أبيض");
  await click("XL");
  await click("أضف للسلة");
  await go("/cart");
  await page.locator(".cartline").nth(2).waitFor();
  assert.equal(await page.locator(".cartline").count(), 3);
  await snap("cart", 1366);
  await page
    .locator(".cartline")
    .filter({ hasText: "أسود" })
    .getByLabel("حذف")
    .click();
  await page
    .locator(".cartline")
    .filter({ hasText: "أبيض" })
    .getByLabel("حذف")
    .click();
  await go("/checkout");
  await click("جديد هنا؟ أنشئ حسابًا");
  await fill("name", "متسوق");
  await sizes();
  await fill("email", "web@example.org");
  await fill("password", password);
  await fill("confirmPassword", password);
  await page
    .locator("button[type=submit],form button:not([type])")
    .first()
    .click();
  await fill("phone", "0790000000");
  await sizes();
  await fill("shippingAddress", "عمان");
  {
    for (const name of ["city", "area", "street", "building"])
      await fill(name, "عمان");
    await page.locator("[name=zoneId]").selectOption({ index: 1 });
  }
  await page.getByRole("button", { name: "تأكيد الطلب" }).waitFor();
  await snap("checkout", 1366);
  await page.getByLabel("رمز الخصم").fill("BIG");
  await click("تطبيق");
  await see("الخصم · 24.00 د.أ");
  await click("إزالة BIG ×");
  await see("الخصم · 0.00 د.أ");
  await click("تأكيد الطلب");
  await see("قيد الانتظار");
  await sizes();
  await page.reload();
  await see("قيد الانتظار");
  await sizes();
  await go("/account/addresses");
  await page.locator("[name=zoneId]").selectOption({ index: 1 });
  for (const n of ["city", "area", "street", "building"]) await fill(n, "عمان");
  await fill("phone", "0790000000");
  await click("حفظ");
  await see("افتراضي");
  await go("/account/profile");
  await fill("name", "متسوق جديد");
  await click("حفظ");
  await see("تم الحفظ");
  await go("/account/orders");
  await see("قيد الانتظار");
  await icon("حسابي");
  await click("تسجيل الخروج");
  await go("/admin");
  await fill("email", process.env.ADMIN_EMAIL);
  await fill("password", process.env.ADMIN_PASSWORD);
  await page.locator("form button:not([type])").click();
  await see("إدارة الطلبات");
  await sizes();
  await page.getByLabel("بحث في المنتجات").waitFor();
  await snap("admin", 1440);
  await snap("admin", 390);
  await page.setViewportSize({ width: 1440, height: 970 });
  await page.getByLabel("بحث في المنتجات").fill("كتّان");
  await page
    .getByText(product.title, { exact: true })
    .first()
    .waitFor({ state: "hidden" });
  await see("قميص كتّان");
  await icon("تعديل");
  await click("حفظ المنتج");
  await see("تم حفظ المنتج");
  await page
    .locator(".workspace>aside")
    .getByText("المنتجات", { exact: true })
    .click();
  await fill("title", "سترة");
  await fill("category", "رجالي");
  await fill("description", "سترة قطنية");
  await fill("price", "18");
  await page
    .locator("#productEditor input[type=file]")
    .first()
    .setInputFiles(["server/images/b0.webp", "server/images/b1.webp"]);
  await page.locator("#productEditor img").nth(1).waitFor();
  await click("إضافة مقاس ولون +");
  await page.getByLabel("SKU").fill("JACKET-33");
  await page.locator("fieldset input[list]").fill("33");
  await page.locator("fieldset input[type=text]").last().fill("أزرق");
  await page.locator("fieldset input[type=number]").first().fill("4");
  await sizes();
  const creation = page.waitForResponse(
    (r) => r.url().endsWith("/products") && r.request().method() === "POST",
  );
  await click("حفظ المنتج");
  const createdProduct = await creation;
  assert.equal(createdProduct.status(), 201);
  const result = await createdProduct.json();
  assert.equal(result.product.variants[0].size, "33");
  assert.equal(result.product.gallery.length, 2);
  await click("إدارة الطلبات");
  await see("كل الطلبات");
  await page.locator("article select").first().waitFor();
  await sizes();
  for (const tab of [
    "العملاء",
    "التوصيل",
    "الكوبونات",
    "إعدادات المتجر",
    "الحملات",
    "المخزون",
    "سجل النشاط",
  ]) {
    await page
      .locator(".workspace>aside")
      .getByText(tab, { exact: true })
      .click();
    await page.waitForTimeout(200);
    if (tab === "الكوبونات") {
      await page.locator(".workspace section form p button").first().click();
      await see("تفاصيل الطلب");
      await page.locator("dialog article").first().waitFor();
      await icon("إغلاق");
    }
    await sizes();
  }
  await go("/admin");
  await page.locator(".workspace>aside").getByText("إعدادات المتجر").click();
  await fill("phone", "");
  await click("حفظ الإعدادات");
  await see("تم الحفظ");
  await go("/shipping");
  await see("المحتوى قيد الإعداد");
  await go("/admin");
  await page.locator(".tiles").waitFor();
  await page.locator(".workspace>aside").getByText("العملاء").click();
  await page.locator(".workspace>aside").getByText("نظرة عامة").click();
  await page.locator(".tiles").waitFor();
  await go("/unknown");
  await click("العودة للمتجر");
  await see(product.title);
  await page.route("**/api/products?*", (route) => route.abort());
  await fill("term", "قطن");
  await icon("تنفيذ البحث");
  await see("إعادة المحاولة");
  await page.unrouteAll();
  await click("إعادة المحاولة");
  await see(product.title);
  assert.deepEqual(errors, []);
  console.log("Browser journeys and eight widths passed");
} finally {
  await browser?.close();
  await vite?.close();
  server?.close();
  await db?.$disconnect();
  rmSync(temp, { recursive: true, force: true });
}
