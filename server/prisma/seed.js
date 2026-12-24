import { db } from "../src/db.js";
import bcrypt from "bcrypt";
import { z } from "zod";

const catalog = [
  [
    "تيشيرت أوفرسايز",
    "قطن بلون فحمي مغسول وقصّة واسعة. المقاس L.",
    16.5,
    18,
    "رجالي",
    "a0",
  ],
  [
    "قميص كتّان",
    "قميص بيج بأكمام طويلة وقصّة مريحة. المقاس M.",
    24,
    12,
    "نسائي",
    "a1",
  ],
  [
    "جينز واسع",
    "دينم أزرق بقصّة ساق واسعة وخصر مرتفع. المقاس 30.",
    29.9,
    14,
    "نسائي",
    "a2",
  ],
  [
    "هودي بني",
    "قماش مبطن مع جيب أمامي وقبعة واسعة. المقاس L.",
    27.5,
    16,
    "للجنسين",
    "a3",
  ],
  [
    "تيشيرت مضلّع",
    "قطن مرن بلون عاجي وقصّة محددة. المقاس S.",
    12,
    11,
    "نسائي",
    "b0",
  ],
  [
    "جاكيت فارسيتي",
    "جاكيت كحلي بأكمام فاتحة وأزرار أمامية. المقاس M.",
    39.95,
    10,
    "للجنسين",
    "b1",
  ],
  [
    "بنطال كارغو",
    "بنطال زيتوني بجيوب جانبية واسعة. المقاس 32.",
    26,
    9,
    "رجالي",
    "b2",
  ],
  [
    "تنورة بليسيه",
    "تنورة سوداء طويلة بطيات ناعمة. المقاس M.",
    22,
    13,
    "نسائي",
    "b3",
  ],
].reverse();

try {
  const email = z
    .string()
    .trim()
    .email()
    .parse(process.env.ADMIN_EMAIL)
    .toLowerCase();
  const raw = process.env.ADMIN_PASSWORD || "";
  if (raw.length < 12 || Buffer.byteLength(raw) > 72)
    throw Error("تحقق من كلمة مرور المدير في .env");
  const password = await bcrypt.hash(raw, 12);
  await db.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: { name: "مدير المتجر", email, password, role: "ADMIN" },
    });
    if (user.role !== "ADMIN") throw Error("البريد مستخدم من عميل");
    if (!(await tx.product.count())) {
      const data = catalog.map(
        ([title, description, price, stock, category, photo]) => ({
          title,
          description,
          price,
          stock,
          category,
          imageUrl:
            (process.env.IMAGE_ORIGIN ||
              "http://localhost:" + (process.env.PORT || 5000)) +
            "/images/" +
            photo +
            ".webp",
        }),
      );
      await tx.product.createMany({ data });
    }
  });
  console.log("تم تجهيز البيانات التجريبية");
} catch (err) {
  console.error("تعذر تجهيز البيانات، تحقق من الإعدادات وبريد المدير");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
