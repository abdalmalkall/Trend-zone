import { z } from "zod";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const id = z.number().int().positive().max(2147483647);
export const paramId = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(id);
export const field = (max) => z.string().trim().min(1).max(max);

export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  const send = (status, error) => res.status(status).json({ error });
  if (err instanceof HttpError) return send(err.status, err.message);
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    if (issue.code === "unrecognized_keys")
      return send(400, "الطلب يحتوي على حقول غير مسموحة");
    const path = issue.path.join(".");
    return send(
      400,
      path
        ? "قيمة الحقل غير صالحة أو مفقودة " + path
        : "بيانات الطلب غير صالحة أو ناقصة",
    );
  }
  if (err.status === 413) return send(413, "حجم البيانات أكبر من المسموح");
  if (err.status === 415) return send(415, "ترميز البيانات غير مدعوم");
  if (err.status === 400) return send(400, "صيغة الطلب غير صحيحة");
  if (err.code === "P2002")
    return send(409, "قيمة مكررة، تحقق من البريد أو الرمز أو المقاس واللون");
  if (err.code === "P2003")
    return send(409, "المنتج مرتبط بطلب سابق ولا يمكن حذفه");
  if (err.code === "P2025") return send(404, "السجل المطلوب غير موجود");
  if (["P1008", "P2028", "P2034"].includes(err.code))
    return send(503, "تعذر إتمام العملية الآن، حاول مجددًا");
  console.error(err.name, err.code);
  return send(500, "حدث خطأ داخلي في الخادم");
}
