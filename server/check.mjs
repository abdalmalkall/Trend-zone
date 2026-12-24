import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createPrivateKey } from "node:crypto";
function read(path) {
  try {
    return parse(readFileSync(path + "/.env"));
  } catch {
    return {};
  }
}
const a = read("server"),
  b = read("client");
let ok = true;
function report(k, v) {
  console.log(k, v ? "جاهز" : "ناقص أو غير صالح");
  if (!v) ok = false;
}
for (const k of ["API_KEY", "AUTH_DOMAIN", "APP_ID", "PROJECT_ID"])
  report("VITE_FIREBASE_" + k, b["VITE_FIREBASE_" + k]?.trim());
report(
  "FIREBASE_CLIENT_EMAIL",
  a.FIREBASE_CLIENT_EMAIL?.endsWith(".iam.gserviceaccount.com"),
);
report(
  "FIREBASE_PROJECT_ID",
  a.FIREBASE_PROJECT_ID && a.FIREBASE_PROJECT_ID === b.VITE_FIREBASE_PROJECT_ID,
);
try {
  report(
    "FIREBASE_PRIVATE_KEY",
    createPrivateKey(a.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"))
      .asymmetricKeyType === "rsa",
  );
} catch {
  report("FIREBASE_PRIVATE_KEY", false);
}
if (!ok) process.exitCode = 1;
