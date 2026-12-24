import { useState } from "react";
import { api, money, message, useStore, useLoad } from "./store";
import { Drawer } from "./Checkout";
import { labels, Orders } from "./Account";
import { Result } from "./ui";
import { Upload } from "./Media";
export function Stats({ data: d }) {
  const [period, periodSet] = useState("day");
  const buckets = {};
  for (const [date, n] of Object.entries(d.daily)) {
    const week = new Date(date);
    week.setUTCDate(week.getUTCDate() - week.getUTCDay());
    const k =
      period === "month"
        ? date.slice(0, 7)
        : period === "week"
          ? week.toISOString().slice(0, 10)
          : date;
    buckets[k] = (buckets[k] || 0) + n;
  }
  const values = Object.entries(buckets).sort().slice(-12);
  const tiles = {
    المنتجات: d.products,
    العملاء: d.customers,
    الطلبات: d.orders,
    "مخزون منخفض": d.low,
    "نفد المخزون": d.out,
    المدفوع: money(d.paid / 1000),
    المسترد: money(d.refunded / 1000),
    "القطع المتاحة": d.units,
    "طلبات اليوم": d.newOrders,
    "المدفوع لطلبات اليوم": money(d.todayPaid / 1000),
  };
  for (const [k, l] of Object.entries(labels))
    if (k !== "PAID" || d.counts[k]) tiles[l] = d.counts[k] || 0;
  return (
    <>
      <div className="tiles">
        {Object.entries(tiles).map(([l, v]) => (
          <div key={l}>
            {l}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mb-7">
        <section className="panel">
          <label>
            الطلبات المدفوعة حسب تاريخ الإنشاء
            <select value={period} onChange={(e) => periodSet(e.target.value)}>
              <option value="day">يومي</option>
              <option value="week">أسبوعي</option>
              <option value="month">شهري</option>
            </select>
          </label>
          {values.length ? (
            values.map(([k, n]) => (
              <div key={k} className="my-3 text-sm">
                {k} · {money(n / 1000)}
                <div
                  className="bg-stone-900 h-2"
                  style={{
                    width:
                      (100 * n) / Math.max(1, ...values.map((v) => v[1])) + "%",
                  }}
                />
              </div>
            ))
          ) : (
            <p>لا توجد مدفوعات</p>
          )}
        </section>
        <section className="panel">
          <b>الأكثر مبيعًا حسب الطلبات المسلّمة</b>
          {d.top.length ? (
            d.top.map((x, i) => (
              <p key={i}>
                {x.title} × {x.n}
              </p>
            ))
          ) : (
            <p>لا توجد طلبات مسلّمة</p>
          )}
        </section>
      </div>
    </>
  );
}
const settingsFields = {
  name: "اسم المتجر",
  logo: "رابط الشعار",
  phone: "الهاتف",
  whatsapp: "واتساب",
  email: "البريد",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  about: "من نحن",
  contact: "تواصل معنا",
  shipping: "التوصيل",
  returns: "الاستبدال والاسترجاع",
  privacy: "الخصوصية",
  terms: "الشروط",
};
export function Settings({ section, categories, refresh }) {
  const { settings: s, toast, reload } = useStore();
  const [urls, set] = useState(s.banners || []),
    [logo, mark] = useState(s.logo || "");
  const banners = section === "banners",
    category = section === "categories";
  async function save(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (category) {
        if (data.from) await api.post("/admin/category", data);
        await api.put("/admin/settings", {
          ...s,
          categories: [
            ...new Set([
              ...(s.categories || []).filter((c) => c !== data.from),
              data.to,
            ]),
          ],
        });
      } else
        await api.put("/admin/settings", {
          ...s,
          ...data,
          ...(banners ? { banners: urls } : { logo }),
        });
      reload();
      refresh();
      toast("تم الحفظ");
    } catch (e) {
      toast(message(e));
    }
  }
  return (
    <form className="panel space-y-4" onSubmit={save}>
      {category ? (
        <>
          <label>
            تغيير اسم تصنيف
            <select name="from">
              <option value="">إضافة تصنيف</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            الاسم الجديد
            <input required name="to" />
          </label>
        </>
      ) : (
        <>
          {Object.entries(
            banners
              ? { headline: "عنوان الحملة", announcement: "الشريط العلوي" }
              : settingsFields,
          ).map(([k, l]) => (
            <label key={k}>
              {l}
              {k === "logo" ? (
                <>
                  <input
                    type="url"
                    value={logo}
                    onChange={(e) => mark(e.target.value)}
                  />
                  <Upload multiple={false} done={([v]) => mark(v)} />
                </>
              ) : [
                  "shipping",
                  "returns",
                  "privacy",
                  "terms",
                  "about",
                  "contact",
                ].includes(k) ? (
                <textarea name={k} defaultValue={s[k]} />
              ) : (
                <input
                  name={k}
                  defaultValue={s[k] || (k === "name" ? "زون ترند" : "")}
                />
              )}
            </label>
          ))}
          {banners && (
            <>
              <Upload done={(rows) => set([...urls, ...rows])} />
              {urls.map((url, i) => (
                <div key={url} className="actions">
                  <img className="w-36" src={url} alt="حملة" />
                  <button
                    type="button"
                    onClick={() => set(urls.filter((_, j) => j !== i))}
                  >
                    إزالة
                  </button>
                </div>
              ))}
            </>
          )}
        </>
      )}
      <button className="btn">حفظ الإعدادات</button>
    </form>
  );
}
function Editor({ row = {}, section, save, open }) {
  const zone = section === "zones";
  const fields = zone
    ? {
        deliveryFee: "رسوم التوصيل",
        freeShippingThreshold: "حد التوصيل المجاني",
        estimatedDelivery: "المدة",
      }
    : {
        code: "الرمز",
        value: "قيمة الخصم",
        minimum: "الحد الأدنى",
        maximum: "سقف الخصم",
        starts: "البداية",
        ends: "النهاية",
        totalLimit: "حد الاستخدام",
        userLimit: "لكل عميل",
      };
  const active = zone ? "isActive" : "active";
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    data[active] = !!data[active];
    for (const k in fields) {
      if (["code", "estimatedDelivery"].includes(k)) continue;
      data[k] =
        data[k] === ""
          ? k === "minimum"
            ? 0
            : null
          : ["starts", "ends"].includes(k)
            ? new Date(data[k]).toISOString()
            : Number(data[k]);
    }
    save(row.id ? "put" : "post", row.id, data);
  }
  return (
    <form className="panel mb-4 space-y-4" onSubmit={submit}>
      <b>{row.governorate || row.code || "إنشاء كوبون"}</b>
      <div className="fields">
        {!zone && (
          <label>
            نوع الخصم
            <select name="kind" defaultValue={row.kind}>
              <option value="PERCENT">نسبة مئوية</option>
              <option value="FIXED">مبلغ بالدينار</option>
            </select>
          </label>
        )}
        {Object.entries(fields).map(([k, l]) => {
          const date = ["starts", "ends"].includes(k);
          const value =
            date && row[k]
              ? new Date(
                  Date.parse(row[k]) -
                    new Date(row[k]).getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16)
              : (row[k] ?? "");
          return (
            <label key={k}>
              {l}
              <input
                name={k}
                type={
                  date
                    ? "datetime-local"
                    : ["code", "estimatedDelivery"].includes(k)
                      ? "text"
                      : "number"
                }
                min="0"
                step={date ? 60 : k.endsWith("Limit") ? 1 : 0.001}
                required={["code", "value"].includes(k)}
                defaultValue={value}
              />
            </label>
          );
        })}
      </div>
      <label>
        <input type="checkbox" name={active} defaultChecked={row[active]} />
        مفعّل
      </label>
      {row.orders && (
        <p>
          الاستخدامات{" "}
          {row.orders.filter((o) => o.status !== "CANCELLED").length} · الطلبات{" "}
          {row.orders.map((o) => (
            <button
              type="button"
              className="underline px-2"
              key={o.id}
              onClick={() => open(o.id)}
            >
              #{o.id}
            </button>
          ))}
        </p>
      )}
      <button className="btn">حفظ</button>
    </form>
  );
}
export function Records({ section }) {
  const [detail, open] = useState(null);
  const [q, type] = useState(""),
    [page, turn] = useState(0);
  const { toast, user, reload } = useStore();
  const path = section === "media" ? "/media" : "/admin/" + section;
  const state = useLoad(
    (signal) => api.get(path, { signal, params: { q } }).then((r) => r.data),
    [section, q],
  );
  async function save(method, id, data) {
    try {
      await api({ method, url: path + (id ? "/" + id : ""), data });
      toast("تم الحفظ");
      state.retry();
      reload();
    } catch (e) {
      toast(message(e));
    }
  }
  return (
    <>
      {detail && (
        <Drawer close={() => open(null)}>
          <Orders admin orderId={detail} onChange={state.retry} />
        </Drawer>
      )}
      {section === "customers" && (
        <label>
          بحث بالاسم أو البريد
          <input
            value={q}
            onChange={(e) => {
              type(e.target.value);
              turn(0);
            }}
          />
        </label>
      )}
      <Result state={state}>
        {(rows) => {
          const slice = rows.slice(page * 12, page * 12 + 12);
          return (
            <>
              {section === "coupons" && (
                <Editor section={section} save={save} />
              )}
              {!rows.length && <p className="p-5">لا توجد سجلات</p>}
              {section === "logs" ? (
                <table>
                  <thead>
                    <tr>
                      <th>المدير</th>
                      <th>العملية</th>
                      <th>التاريخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((r) => (
                      <tr key={r.id}>
                        <td>{r.actor}</td>
                        <td dir="ltr">{r.action}</td>
                        <td>{new Date(r.createdAt).toLocaleString("ar-JO")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                slice.map((r) =>
                  section === "customers" ? (
                    <article className="panel my-4" key={r.id}>
                      {r.avatarUrl && (
                        <img className="w-14" src={r.avatarUrl} alt="" />
                      )}
                      <b>
                        {r.name} · {r.email}
                      </b>
                      <p>
                        {r.authProvider} ·{" "}
                        {new Date(r.createdAt).toLocaleDateString("ar-JO")} ·{" "}
                        {r.role === "ADMIN" ? "مدير" : "عميل"}
                      </p>
                      <p>
                        المدفوع{" "}
                        {money(
                          r.orders
                            .filter((o) => o.paymentStatus === "PAID")
                            .reduce(
                              (a, o) => a + Math.round(o.total * 1000),
                              0,
                            ) / 1000,
                        )}
                      </p>
                      <details>
                        <summary>الطلبات ({r.orders.length})</summary>
                        {r.orders.map((o) => (
                          <button
                            className="block underline"
                            key={o.id}
                            onClick={() => open(o.id)}
                          >
                            #{o.id} · {labels[o.status]} · {money(o.total)}
                          </button>
                        ))}
                      </details>
                      {r.id !== user.id && (
                        <button
                          className="underline"
                          onClick={() =>
                            confirm("تأكيد تغيير حالة الحساب؟") &&
                            save("patch", r.id, { active: !r.active })
                          }
                        >
                          {r.active ? "تعطيل" : "تفعيل"}
                        </button>
                      )}
                    </article>
                  ) : section === "media" ? (
                    <div key={r} className="actions mb-3">
                      <img className="w-24" src={r} alt="غير مرتبطة" />
                      <button
                        onClick={() =>
                          confirm("حذف الملف غير المرتبط نهائيًا؟") &&
                          save("delete", r.split("/").pop().split(".")[0])
                        }
                      >
                        حذف نهائي
                      </button>
                    </div>
                  ) : (
                    <Editor
                      open={open}
                      key={r.id}
                      section={section}
                      row={r}
                      save={save}
                    />
                  ),
                )
              )}
              {rows.length > 12 && (
                <div className="actions">
                  <button disabled={!page} onClick={() => turn(page - 1)}>
                    السابق
                  </button>
                  {page + 1}
                  <button
                    disabled={(page + 1) * 12 >= rows.length}
                    onClick={() => turn(page + 1)}
                  >
                    التالي
                  </button>
                </div>
              )}
            </>
          );
        }}
      </Result>
    </>
  );
}
