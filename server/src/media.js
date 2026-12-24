import express from "express";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "./db.js";
import { protect, admin } from "./auth.js";
import { HttpError } from "./http.js";
export const media = express.Router();
const root =
  process.env.UPLOAD_DIR ||
  fileURLToPath(new URL("../uploads/", import.meta.url));
const origin =
  process.env.IMAGE_ORIGIN || "http://localhost:" + (process.env.PORT || 5000);
const url = (id) => origin + "/uploads/" + id + ".webp";
media.get("/uploads/:file", (req, res, next) => {
  if (!/^[a-f0-9-]{36}(-thumb)?\.webp$/.test(req.params.file)) return next();
  res.sendFile(resolve(root, req.params.file), (err) => {
    if (err) next(new HttpError(404, "الصورة غير موجودة"));
  });
});
media.use("/api/media", protect, admin);
media.post(
  "/api/media",
  rateLimit({
    limit: 60,
    windowMs: 60000,
    message: { error: "انتظر قبل رفع المزيد" },
  }),
  express.raw({ type: () => true, limit: "8mb", inflate: false }),
  async (req, res) => {
    const invalid = new HttpError(
      400,
      "استخدم صورة JPEG أو PNG أو WebP سليمة حتى ٨ ميغابايت و٢٤ مليون بكسل",
    );
    if (!Buffer.isBuffer(req.body)) throw invalid;
    const photo = sharp(req.body, {
      limitInputPixels: 24000000,
      failOn: "warning",
    });
    const meta = await photo.metadata().catch(() => null);
    if (
      !meta ||
      !["jpeg", "png", "webp"].includes(meta.format) ||
      meta.width > 8000 ||
      meta.height > 8000 ||
      meta.pages > 1
    )
      throw invalid;
    const id = randomUUID();
    await mkdir(root, { recursive: true });
    try {
      for (const [suffix, n] of [
        ["", 2000],
        ["-thumb", 400],
      ])
        await photo
          .clone()
          .rotate()
          .resize(n, n, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 86 })
          .toFile(resolve(root, id + suffix + ".webp"));
    } catch {
      await remove(id);
      throw invalid;
    }
    res.status(201).json({ url: url(id), thumbnail: url(id + "-thumb") });
  },
);
async function remove(id) {
  for (const suffix of ["", "-thumb"])
    await unlink(resolve(root, id + suffix + ".webp")).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
}
async function references() {
  const rows = await db.$transaction([
    db.product.findMany({ select: { gallery: true, imageUrl: true } }),
    db.productVariant.findMany({ select: { imageUrl: true } }),
    db.orderItem.findMany({ select: { productImageSnapshot: true } }),
    db.setting.findMany(),
    db.user.findMany({ select: { avatarUrl: true } }),
  ]);
  return JSON.stringify(rows);
}
media.get("/api/media", async (req, res) => {
  const refs = await references();
  const files = await readdir(root).catch(() => []);
  res.json(
    files
      .filter(
        (f) =>
          /^[a-f0-9-]{36}\.webp$/.test(f) && !refs.includes(f.slice(0, 36)),
      )
      .map((f) => url(f.slice(0, 36))),
  );
});
media.delete("/api/media/:id", async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  if ((await references()).includes(id))
    throw new HttpError(409, "الصورة مرتبطة بسجل محفوظ");
  await remove(id);
  res.sendStatus(204);
});
