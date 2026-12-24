import "dotenv/config";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { HttpError } from "./http.js";
const {
  FIREBASE_PROJECT_ID: projectId,
  FIREBASE_CLIENT_EMAIL: clientEmail,
  FIREBASE_PRIVATE_KEY: key,
} = process.env;
let auth;
if (projectId && clientEmail && key) {
  try {
    auth = getAuth(
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey: key.replace(/\\n/g, "\n"),
        }),
      }),
    );
  } catch {
    console.warn("تعذر تهيئة Firebase");
  }
}
export async function verifyGoogle(token, verifier = auth) {
  if (!verifier)
    throw new HttpError(
      503,
      "الدخول عبر Google غير متاح حتى إعداد Firebase على الخادم",
    );
  let claims;
  try {
    claims = await verifier.verifyIdToken(token);
  } catch (e) {
    throw new HttpError(
      401,
      e.code === "auth/id-token-expired"
        ? "انتهت صلاحية رمز Google"
        : "رمز Google غير صالح",
    );
  }
  if (
    !claims.email_verified ||
    !claims.email ||
    !claims.uid ||
    claims.firebase?.sign_in_provider !== "google.com"
  )
    throw new HttpError(403, "يلزم حساب Google ببريد موثق");
  return claims;
}
