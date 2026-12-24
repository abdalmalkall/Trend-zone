import { env } from "./config.js";
import { verifyGoogle } from "./firebase.js";
import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "./db.js";
import { field, HttpError, id } from "./http.js";

const secret = env.JWT_SECRET;
const select = {
  active: true,
  version: true,
  authProvider: true,
  avatarUrl: true,
  id: true,
  name: true,
  email: true,
  role: true,
};
const login = z
  .object({
    email: field(254).email().toLowerCase(),
    password: z
      .string()
      .min(8)
      .refine((s) => Buffer.byteLength(s) <= 72),
  })
  .strict();
const register = login.extend({ name: field(100) });
export const auth = Router();

export function session({ version, active, ...user }) {
  if (!active) throw new HttpError(403, "الحساب معطل");
  const token = jwt.sign({ version }, secret, {
    subject: String(user.id),
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN,
  });
  return { token, user };
}

export async function protect(req, res, next) {
  const token = /^Bearer +([^\s]+)$/i.exec(req.get("authorization") || "")?.[1];
  let userId, claims;
  try {
    userId = id.parse(
      Number(
        (claims = jwt.verify(token, secret, { algorithms: ["HS256"] })).sub,
      ),
    );
  } catch {
    throw new HttpError(401, "رمز الدخول مفقود أو غير صالح أو منتهي الصلاحية");
  }
  req.user = await db.user.findUnique({ where: { id: userId }, select });
  if (!req.user?.active || req.user.version !== (claims.version ?? 0))
    throw new HttpError(401, "الحساب غير موجود");
  delete req.user.version;
  delete req.user.active;
  next();
}

export function admin(req, res, next) {
  if (req.user.role !== "ADMIN")
    throw new HttpError(403, "هذه العملية متاحة للمدير فقط");
  next();
}

auth.post("/register", async (req, res) => {
  const { name, email, password } = register.parse(req.body);
  const user = await db.user.create({
    data: { name, email, password: await bcrypt.hash(password, 12) },
    select,
  });
  res.status(201).json(session(user));
});

auth.post("/login", async (req, res) => {
  const { email, password } = login.parse(req.body);
  const record = await db.user.findUnique({ where: { email } });
  if (record && !record.password)
    throw new HttpError(
      400,
      "هذا الحساب مسجل باستخدام Google، يرجى المتابعة باستخدام Google.",
    );
  if (!record || !(await bcrypt.compare(password, record.password))) {
    throw new HttpError(401, "البريد الإلكتروني أو كلمة المرور غير صحيحة");
  }
  const user = Object.fromEntries(
    Object.keys(select).map((k) => [k, record[k]]),
  );
  res.json(session(user));
});

auth.get("/me", protect, (req, res) => res.json({ user: req.user }));
auth.post("/google", async (req, res) => {
  const { idToken } = z
    .object({ idToken: field(16384) })
    .strict()
    .parse(req.body);
  res.json(await googleSession(await verifyGoogle(idToken)));
});
export async function googleSession({ uid, email: raw, name, picture }) {
  const email = field(254).email().toLowerCase().parse(raw);
  let user = await db.user.findUnique({ where: { firebaseUid: uid }, select });
  if (!user) {
    const existing = await db.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (existing) {
      if (existing.role === "ADMIN")
        throw new HttpError(409, "لا يمكن ربط حساب المدير بتسجيل Google");
      throw new HttpError(
        409,
        "البريد مرتبط بحساب قائم، استخدم طريقة الدخول الأصلية",
      );
    }
    user = await db.user.create({
      data: {
        email,
        name: name || email,
        avatarUrl: picture || null,
        firebaseUid: uid,
        authProvider: "GOOGLE",
      },
      select,
    });
  }
  if (user.role === "ADMIN" && user.authProvider !== "GOOGLE")
    throw new HttpError(403, "لا يمكن استخدام Google لحساب المدير");
  return session(user);
}
