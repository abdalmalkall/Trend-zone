import "dotenv/config";
import { z } from "zod";
const parsed = z
  .object({
    DATABASE_URL: z.string().startsWith("file:").min(6),
    JWT_SECRET: z.string().trim().min(32),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^[1-9][0-9]*[smhd]$/)
      .default("24h"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_URL: z.string().url().default("http://localhost:5173"),
  })
  .safeParse(process.env);
if (!parsed.success)
  throw Error(
    "تحقق من إعدادات الخادم " +
      parsed.error.issues.map((i) => i.path.join(".")).join(", "),
  );
export const env = parsed.data;
