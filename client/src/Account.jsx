import { configured, googleToken, endGoogle } from "./firebase";
import { lookup } from "./store";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { api, message, money, useLoad, useStore } from "./store";
import { Banner, Empty, Photo, Qty, Result } from "./ui";

export function Auth({ register = false }) {
  const { login, user } = useStore();
  const { state } = useLocation();
  const [error, set] = useState("");
  const [busy, wait] = useState(false);
  const [visible, toggle] = useState(false);
  async function google() {
    wait(true);
    set("");
    try {
      const idToken = await googleToken();
      await login((await api.post("/auth/google", { idToken })).data);
    } catch (e) {
      set(message(e));
      await endGoogle().catch(() => {});
    } finally {
      wait(false);
    }
  }
  const title = register ? "إنشاء حساب" : "تسجيل الدخول";
  if (user) return <Navigate replace to={state?.from || "/"} />;
  async function submit(e) {
    e.preventDefault();
    wait(true);
    set("");
    try {
      const body = Object.fromEntries(new FormData(e.currentTarget));
      if (register && body.password !== body.confirmPassword)
        return set("كلمتا المرور غير متطابقتين");
      delete body.confirmPassword;
      const { data } = await api.post(
        register ? "/auth/register" : "/auth/login",
        body,
      );
      await login(data);
    } catch (e) {
      set(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form className="panel mx-auto max-w-md space-y-5" onSubmit={submit}>
      <Link to="/" className="brand">
        زون ترند
      </Link>
      <h2>{title}</h2>
      {register && (
        <label>
          الاسم
          <input name="name" required maxLength="100" autoComplete="name" />
        </label>
      )}
      <label>
        البريد الإلكتروني
        <input
          name="email"
          type="email"
          dir="ltr"
          required
          autoComplete="email"
        />
      </label>
      <label>
        كلمة المرور
        <input
          name="password"
          type={visible ? "text" : "password"}
          dir="ltr"
          required
          minLength="8"
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      {register && (
        <label>
          تأكيد كلمة المرور
          <input
            name="confirmPassword"
            type={visible ? "text" : "password"}
            required
            autoComplete="new-password"
            dir="ltr"
          />
        </label>
      )}
      <button
        type="button"
        className="block underline"
        onClick={() => toggle(!visible)}
      >
        {visible ? "إخفاء" : "إظهار"} كلمة المرور
      </button>
      <small>كلمة المرور 8 أحرف على الأقل</small>
      <Banner error={error} />
      <button className="btn w-full mt-5" disabled={busy}>
        {busy ? "جار الإرسال…" : title}
      </button>
      <p className="text-center">أو</p>
      <button
        type="button"
        disabled={!configured || busy}
        onClick={google}
        className="w-full border rounded-lg flex gap-3 items-center justify-center p-3"
      >
        <svg width="20" viewBox="0 0 48 48" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M46 24.5c0-1.6-.14-3.14-.4-4.5H24v8.52h12.34a10.55 10.55 0 0 1-4.58 6.93v5.66h7.42C43.52 37.12 46 31.36 46 24.5"
          />
          <path
            fill="#34A853"
            d="M24 47c6.2 0 11.4-2.05 15.18-5.89l-7.42-5.66A14 14 0 0 1 11 28.4H3.3V34A23 23 0 0 0 24 47"
          />
          <path
            fill="#FBBC05"
            d="M11 28.4a14 14 0 0 1 0-8.8V14H3.3a23 23 0 0 0 0 20Z"
          />
          <path
            fill="#EA4335"
            d="M24 10a13 13 0 0 1 9.3 3.6L40 7A23 23 0 0 0 3.3 14l7.7 5.6A14 14 0 0 1 24 10"
          />
        </svg>
        المتابعة باستخدام Google
      </button>
      {!configured && (
        <p className="text-sm">
          دخول Google غير متاح مؤقتًا لعدم إعداد Firebase
        </p>
      )}
      <Link
        className="block text-center underline"
        to={register ? "/login" : "/register"}
        state={state}
      >
        {register ? "لديك حساب؟ سجّل الدخول" : "جديد هنا؟ أنشئ حسابًا"}
      </Link>
    </form>
  );
}

export const labels = {
  CONFIRMED: "مؤكد",
  PROCESSING: "قيد التجهيز",
  DELIVERED: "تم التسليم",
  PENDING: "قيد الانتظار",
  PAID: "مدفوع (حالة قديمة)",
  SHIPPED: "تم الشحن",
  CANCELLED: "ملغى",
};
export function Orders({ admin = false, onChange, orderId }) {
  const { toast } = useStore();
  const [busy, wait] = useState(false),
    [page, turn] = useState(0);
  const [query, search] = useState(""),
    [status, filter] = useState("");
  const state = useLoad(
    (signal) =>
      api
        .get(admin ? "/orders" : "/orders/my-orders", {
          signal,
          params: {
            page: page + 1,
            order: orderId || query || undefined,
            status: status || undefined,
          },
        })
        .then((r) => r.data),
    [admin, page, orderId, query, status],
  );
  async function update(id, status) {
    if (
      status === "CANCELLED" &&
      !confirm("إلغاء الطلب نهائيًا وإرجاع الكمية للمخزون؟")
    )
      return;
    wait(true);
    try {
      if (!admin) await api.post("/orders/" + id + "/cancel");
      else if (status.startsWith("pay"))
        await api.patch("/orders/" + id + "/payment", {
          paymentStatus: status.slice(3),
        });
      else await api.patch("/orders/" + id + "/status", { status });
      state.retry();
      onChange?.();
      toast("تم تحديث الحالة");
    } catch (e) {
      toast(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h2>{orderId ? "تفاصيل الطلب" : admin ? "كل الطلبات" : "طلباتي"}</h2>
      {admin && !orderId && (
        <div className="grid sm:grid-cols-2 gap-4 mb-5">
          <label>
            رقم الطلب
            <input
              value={query}
              onChange={(e) => {
                turn(0);
                search(
                  e.target.value
                    .replace(/[^0-9]/g, "")
                    .replace(/^0+/, "")
                    .slice(0, 9),
                );
              }}
            />
          </label>
          <label>
            تصفية الحالة
            <select
              value={status}
              onChange={(e) => {
                turn(0);
                filter(e.target.value);
              }}
            >
              <option value="">الكل</option>
              {Object.entries(labels).map(([s, l]) => (
                <option key={s} value={s}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <Result state={state}>
        {({ orders, total }) => {
          return orders.length ? (
            <>
              {" "}
              {orders.map((o) => (
                <article className="panel mb-5" key={o.id}>
                  <div className="flex items-center flex-wrap justify-between gap-3">
                    <b>
                      طلب #{o.id} ·{" "}
                      {new Date(o.createdAt).toLocaleDateString("ar-JO")}
                    </b>
                    {admin ? (
                      <select
                        className="w-auto"
                        aria-label="حالة الطلب"
                        disabled={
                          busy || ["CANCELLED", "DELIVERED"].includes(o.status)
                        }
                        value={o.status}
                        onChange={(e) => update(o.id, e.target.value)}
                      >
                        {Object.entries(labels)
                          .filter(([s]) => s !== "PAID" || o.status === "PAID")
                          .map(([s, label]) => (
                            <option value={s} key={s}>
                              {label}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <span
                        data-status={o.status}
                        className="bg-stone-100 px-4 py-2 rounded-full"
                      >
                        {labels[o.status]}
                      </span>
                    )}
                  </div>
                  <p className="my-3">
                    {o.delivery && (
                      <>
                        {o.delivery.fullName} · {o.delivery.governorate} ·{" "}
                        {o.delivery.city} · {o.delivery.area} ·{" "}
                        {o.delivery.street} · {o.delivery.building} ·{" "}
                        {o.delivery.landmark} {o.delivery.extraPhone}{" "}
                        {o.delivery.notes}
                        <br />
                      </>
                    )}
                    {o.shippingAddress} · <bdi>{o.phone}</bdi>
                  </p>
                  {o.items.map((i) => (
                    <div className="flex items-center gap-3 my-3" key={i.id}>
                      <div className="w-16 shrink-0">
                        <Photo
                          item={{
                            ...i.product,
                            imageUrl:
                              i.productImageSnapshot || i.product.imageUrl,
                          }}
                        />
                      </div>
                      {i.productTitleSnapshot || i.product.title}{" "}
                      {i.selectedColor} {i.selectedSize} {i.skuSnapshot} ·{" "}
                      {money(i.priceAtPurchase)} × {i.quantity}
                      <span className="ms-auto">
                        {money(i.priceAtPurchase * i.quantity)}
                      </span>
                    </div>
                  ))}
                  <p>
                    التوصيل {money(o.shippingFee)} · الخصم{" "}
                    {money(o.discountAmount)} {o.couponCode}
                  </p>
                  <p>
                    الدفع عند الاستلام ·{" "}
                    {
                      { PAID: "مدفوع", REFUNDED: "مسترد", UNPAID: "غير مدفوع" }[
                        o.paymentStatus
                      ]
                    }
                  </p>
                  {admin &&
                    o.paymentStatus !== "REFUNDED" &&
                    !(
                      o.status === "CANCELLED" && o.paymentStatus === "UNPAID"
                    ) && (
                      <button
                        className="underline m-3"
                        disabled={busy}
                        onClick={() =>
                          confirm("تأكيد تسجيل العملية المالية؟") &&
                          update(
                            o.id,
                            o.paymentStatus === "PAID"
                              ? "payREFUNDED"
                              : "payPAID",
                          )
                        }
                      >
                        {o.paymentStatus === "PAID"
                          ? "تسجيل استرداد"
                          : "تسجيل التحصيل"}
                      </button>
                    )}
                  {!admin &&
                    ["PENDING", "CONFIRMED", "PROCESSING"].includes(
                      o.status,
                    ) && (
                      <button
                        className="underline m-3"
                        disabled={busy}
                        onClick={() => update(o.id, "CANCELLED")}
                      >
                        إلغاء الطلب
                      </button>
                    )}
                  <strong>الإجمالي {money(o.total)}</strong>
                </article>
              ))}
              {total > 12 && (
                <div className="actions">
                  <button disabled={!page} onClick={() => turn(page - 1)}>
                    السابق
                  </button>
                  {page + 1}
                  <button
                    disabled={(page + 1) * 12 >= total}
                    onClick={() => turn(page + 1)}
                  >
                    التالي
                  </button>
                </div>
              )}
            </>
          ) : (
            <Empty title="لا توجد طلبات بعد" />
          );
        }}
      </Result>
    </>
  );
}
