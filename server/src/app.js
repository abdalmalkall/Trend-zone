import { manage } from "./manage.js";
import { media } from "./media.js";
import { db } from "./db.js";
import { env } from "./config.js";
import helmet from "helmet";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { auth } from "./auth.js";
import { products } from "./products.js";
import { orders } from "./orders.js";
import { errors } from "./http.js";

export const app = express();
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(compression());
app.use(cors({ origin: env.CLIENT_URL }));
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 60000,
    limit: 30,
    skip: (req) => req.method !== "POST",
    message: { error: "محاولات كثيرة، انتظر دقيقة" },
  }),
);
app.use(
  "/images",
  express.static(fileURLToPath(new URL("../images", import.meta.url))),
);
app.use((req, res, next) => {
  const path = req.path;
  res.on("finish", () => {
    if (
      req.user?.role === "ADMIN" &&
      res.statusCode < 300 &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
      /^\/api\/(admin|products|media|orders)/.test(path) &&
      !path.endsWith("/lookup") &&
      !path.endsWith("/quote")
    )
      db.audit
        .create({
          data: {
            actor: req.user.id,
            action: req.method + " " + path.slice(0, 160),
          },
        })
        .catch(() => console.warn("تعذر حفظ سجل الإدارة"));
  });
  next();
});
app.use(
  "/api/account/profile",
  rateLimit({
    limit: 15,
    windowMs: 60000,
    message: { error: "انتظر دقيقة قبل إعادة المحاولة" },
  }),
);
app.use(
  "/api/contact",
  rateLimit({ windowMs: 60000, limit: 10, message: { error: "انتظر قبل إرسال رسالة أخرى" } }),
);
app.use(media);
app.use(express.json({ limit: "100kb" }));
app.use("/api/auth", auth);
app.use("/api", manage);
app.use("/api/products", products);
app.use("/api/orders", orders);
app.use((req, res) => res.status(404).json({ error: "المسار غير موجود" }));
app.use(errors);
