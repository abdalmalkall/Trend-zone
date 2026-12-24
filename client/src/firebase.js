const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const configured = Object.values(config).every(Boolean);
const messages = {
  "popup-closed-by-user": "أُغلقت نافذة الدخول",
  "popup-blocked": "اسمح بالنوافذ المنبثقة لتسجيل الدخول",
  "network-request-failed": "تعذر الاتصال بشبكة Google",
  "unauthorized-domain": "النطاق غير معتمد في Firebase",
  "invalid-api-key": "مفتاح Firebase غير صالح",
  "operation-not-allowed": "الدخول عبر Google غير مفعّل",
  "account-exists-with-different-credential":
    "استخدم طريقة الدخول الأصلية للحساب",
};
let auth;
export async function googleToken() {
  try {
    const [{ initializeApp }, sdk] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
    ]);
    auth ??= sdk.getAuth(initializeApp(config));
    await sdk.setPersistence(auth, sdk.inMemoryPersistence);
    const result = await sdk.signInWithPopup(
      auth,
      new sdk.GoogleAuthProvider(),
    );
    return await result.user.getIdToken();
  } catch (e) {
    throw Object.assign(e, {
      messageAr: messages[e.code?.split("/")[1]] || "تعذر الدخول عبر Google",
    });
  }
}
export async function endGoogle() {
  if (auth) await (await import("firebase/auth")).signOut(auth);
}
