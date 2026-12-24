import { randomBytes } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import { parse } from "dotenv";
const fresh = { flag: "wx", mode: 0o600 };
if (!existsSync("../client/.env"))
  writeFileSync(
    "../client/.env",
    readFileSync("../client/.env.example"),
    fresh,
  );
if (!existsSync(".env"))
  writeFileSync(".env", readFileSync(".env.example"), fresh);
const settings = parse(readFileSync(".env"));
for (const key of ["JWT_SECRET", "ADMIN_PASSWORD"]) {
  if (!settings[key])
    appendFileSync(
      ".env",
      "\n" + key + "=" + randomBytes(32).toString("hex") + "\n",
    );
}
if (
  settings.DATABASE_URL === "file:./fashion.db" &&
  !existsSync("prisma/fashion.db")
)
  writeFileSync("prisma/fashion.db", "", fresh);
