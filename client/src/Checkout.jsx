import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  api,
  useStore,
  useLoad,
  money,
  message,
  lookup,
  rowKey,
} from "./store";
import { Empty, Qty, Photo, Banner, Result } from "./ui";
export function Drawer({ children, close }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      className="drawer"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button
          aria-label="إغلاق"
          className="float-left text-2xl"
          onClick={close}
        >
          ×
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function Address({ value = {}, zone, onZone }) {
  const { zones, user } = useStore();
  return (
    <div className="fields">
      {Object.entries({
        fullName: "الاسم الكامل",
        phone: "رقم الهاتف",
        extraPhone: "هاتف إضافي",
        city: "المدينة",
        area: "المنطقة",
        street: "الشارع",
        building: "رقم المبنى",
        landmark: "أقرب معلم",
        notes: "ملاحظات",
      }).map(([k, l]) => (
        <label key={k}>
          {l}
          <input
            name={k}
            type={/phone/i.test(k) ? "tel" : "text"}
            defaultValue={value[k] ?? (k === "fullName" ? user.name : "")}
            required={!["extraPhone", "landmark", "notes"].includes(k)}
          />
        </label>
      ))}
      <label>
        المحافظة
        <select
          name="zoneId"
          required
          {...(onZone
            ? { value: zone, onChange: (e) => onZone(e.target.value) }
            : { defaultValue: value.zoneId || "" })}
        >
          <option value="">اختر المحافظة</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.governorate} · {money(z.deliveryFee)} {z.estimatedDelivery}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
export function Cart({ checkout = false, mini = false }) {
  const {
    cart,
    likes,
    toggle,
    change,
    clear,
    toast,
    coupon,
    setCoupon,
    user,
    zones,
    addresses,
    showMini,
  } = useStore();
  const [code, type] = useState(coupon),
    [address, pick] = useState(addresses.length ? 0 : -1),
    [zone, select] = useState(addresses[0]?.zoneId || "");
  const [busy, wait] = useState(false),
    [error, set] = useState("");
  const navigate = useNavigate();
  const ids = [...new Set(cart.map((v) => v.productId))];
  const state = useLoad((signal) => lookup(ids, signal), [ids.join(",")]);
  const quote = useLoad(
    (signal) =>
      user && cart.length
        ? api
            .post(
              "/orders/quote",
              {
                items: cart,
                couponCode: coupon || undefined,
                zoneId: Number(zone) || undefined,
              },
              { signal },
            )
            .then((r) => r.data)
        : Promise.resolve(null),
    [JSON.stringify(cart), coupon, zone, user?.id],
  );
  if (!cart.length) return <Empty title="سلتك فارغة" />;
  async function submit(e) {
    e.preventDefault();
    if (busy || !quote.data) return;
    const { phone, shippingAddress, ...delivery } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    delivery.zoneId = Number(delivery.zoneId);
    if (
      [phone, delivery.extraPhone].some(
        (n) => n && !/^(0|\+962|00962)7\d{8}$/.test(n.replace(/[ ()-]/g, "")),
      )
    )
      return set("أدخل رقمًا خلويًا أردنيًا صحيحًا");
    wait(true);
    set("");
    try {
      const body = {
        items: cart,
        delivery,
        phone,
        shippingAddress:
          shippingAddress.trim() ||
          [delivery.city, delivery.street, delivery.building].join("، "),
        couponCode: coupon || undefined,
        paymentMethod: "COD",
        expectedTotal: quote.data.total,
      };
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(JSON.stringify([user.id, body])),
          ),
        ),
      ).join("-");
      const prev = JSON.parse(sessionStorage.getItem("zt.checkout") || "{}");
      const key = prev.digest === digest ? prev.key : crypto.randomUUID();
      sessionStorage.setItem("zt.checkout", JSON.stringify({ key, digest }));
      const { data } = await api.post("/orders", body, {
        headers: { "Idempotency-Key": key },
      });
      sessionStorage.removeItem("zt.checkout");
      clear();
      toast("تم تأكيد الطلب رقم " + data.order.id);
      navigate("/orders", { replace: true });
    } catch (e) {
      set(message(e));
      quote.retry();
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h2>{checkout ? "إتمام الطلب" : "سلة التسوّق"}</h2>
      <Result state={state}>
        {(products) => {
          let subtotal = 0,
            invalid = false;
          const rows = cart.map((i) => {
            const p = products.find((p) => p.id === i.productId),
              v = p?.variants.find((v) => v.id === i.variantId && v.isActive);
            const max =
              !p || ((p.variants.length || i.variantId) && !v)
                ? 0
                : (v || p).stock;
            const price = v?.priceOverride ?? p?.price ?? 0;
            subtotal += Math.round(price * 1000) * i.quantity;
            if (max < i.quantity) invalid = true;
            return (
              <div key={rowKey(i)} className="cartline">
                <div>
                  {p && (
                    <Link to={"/products/" + p.id}>
                      <Photo
                        item={{ ...p, imageUrl: v?.imageUrl || p.imageUrl }}
                      />
                    </Link>
                  )}
                </div>
                <div>
                  <b>{p?.title || "منتج محذوف"}</b>
                  <p>
                    {v?.color} {v?.size} · {money(price)} × {i.quantity}
                  </p>
                  {p?.originalPrice > price && (
                    <del>{money(p.originalPrice)}</del>
                  )}
                  {max < i.quantity && (
                    <Banner error="الكمية أو الخيار غير متاح" />
                  )}
                  {!checkout && (
                    <>
                      <Qty
                        value={i.quantity}
                        max={Math.min(10000, max)}
                        onChange={(q) => change(i.productId, q, i.variantId)}
                      />
                      <div className="flex flex-wrap gap-3 text-sm underline">
                        <button
                          aria-label="حذف"
                          onClick={() => change(i.productId, 0, i.variantId)}
                        >
                          حذف
                        </button>
                        {p && (
                          <button
                            onClick={() => {
                              if (!likes.includes(i.productId))
                                toggle(i.productId);
                              change(i.productId, 0, i.variantId);
                            }}
                          >
                            نقل للمفضلة
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          });
          const q = quote.data;
          return (
            <div
              className={
                mini ? "" : "grid lg:grid-cols-[1fr_390px] gap-7 items-start"
              }
            >
              <div>
                {rows}
                {checkout && (
                  <form id="checkout" className="panel" onSubmit={submit}>
                    <h2>عنوان التوصيل</h2>
                    {addresses.length > 0 && (
                      <select
                        aria-label="عنوان محفوظ"
                        value={address}
                        onChange={(e) => {
                          const i = Number(e.target.value);
                          pick(i);
                          select(addresses[i]?.zoneId || "");
                        }}
                      >
                        <option value="-1">عنوان جديد</option>
                        {addresses.map((a, i) => (
                          <option key={i} value={i}>
                            {a.city} · {a.street}
                          </option>
                        ))}
                      </select>
                    )}
                    <Address
                      key={address}
                      value={addresses[address]}
                      zone={zone}
                      onZone={select}
                    />
                    <label>
                      تفاصيل العنوان
                      <input
                        name="shippingAddress"
                        key={address}
                        defaultValue={addresses[address]?.street || ""}
                      />
                    </label>
                    {!zones.length && (
                      <Banner error="لم يفعّل المتجر مناطق التوصيل بعد" />
                    )}
                  </form>
                )}
              </div>
              <aside className="panel space-y-4">
                <h3>ملخص الطلب</h3>
                <div className="flex gap-2 items-end">
                  <label className="flex-1">
                    رمز الخصم
                    <input
                      value={code}
                      onChange={(e) => type(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    onClick={() => {
                      setCoupon(code.trim());
                      if (!user) toast("سيتم التحقق بعد تسجيل الدخول");
                    }}
                  >
                    تطبيق
                  </button>
                </div>
                {coupon && (
                  <button
                    onClick={() => {
                      type("");
                      setCoupon("");
                    }}
                  >
                    إزالة {coupon} ×
                  </button>
                )}
                <Banner error={quote.error || error} />
                <p>
                  المجموع قبل الكوبون · {money(q?.subtotal ?? subtotal / 1000)}
                </p>
                <p>الخصم · {money(q?.discountAmount || 0)}</p>
                <p>
                  التوصيل ·{" "}
                  {zone && q
                    ? q.shippingFee
                      ? money(q.shippingFee)
                      : "مجاني"
                    : "عند اختيار المحافظة"}
                </p>
                <strong className="block text-xl">
                  المجموع {money(q?.total ?? subtotal / 1000)}
                </strong>
                {checkout ? (
                  <>
                    <p>الدفع عند الاستلام</p>
                    <button
                      className="btn w-full"
                      form="checkout"
                      disabled={
                        busy ||
                        invalid ||
                        !q ||
                        !zones.some((z) => z.id === Number(zone))
                      }
                    >
                      {busy ? "جار التأكيد…" : "تأكيد الطلب"}
                    </button>
                    <Link to="/cart">تعديل السلة</Link>
                  </>
                ) : (
                  !invalid && (
                    <Link className="btn w-full" to="/checkout">
                      إتمام الطلب
                    </Link>
                  )
                )}
                {mini && (
                  <Link
                    to="/cart"
                    className="block underline"
                    onClick={() => showMini(false)}
                  >
                    عرض السلة
                  </Link>
                )}
                <Link
                  to="/"
                  className="block underline"
                  onClick={() => showMini(false)}
                >
                  العودة للتسوق
                </Link>
              </aside>
            </div>
          );
        }}
      </Result>
    </>
  );
}
