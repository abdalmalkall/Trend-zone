import { useState, useEffect } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { api, message, money, useLoad, useStore } from "./store";
import { Banner, Photo, Result } from "./ui";
import { labels, Orders } from "./Account";

import { Media } from "./Media";
import { Stats, Settings, Records, Messages } from "./Dashboard";
const tabs = {
  overview: "نظرة عامة",
  products: "المنتجات",
  categories: "التصنيفات",
  variants: "المقاسات والألوان",
  inventory: "المخزون",
  orders: "إدارة الطلبات",
  customers: "العملاء",
  messages: "رسائل التواصل",
  coupons: "الكوبونات",
  zones: "التوصيل",
  banners: "الحملات",
  settings: "إعدادات المتجر",
  media: "صور غير مرتبطة",
  logs: "سجل النشاط",
};
export default function Admin({ refresh, categories }) {
  const [tab, go] = useState("overview");
  const { settings, user } = useStore();
  const stats = useLoad(
    (signal) =>
      tab === "overview"
        ? api.get("/admin/stats", { signal }).then((r) => r.data)
        : Promise.resolve(null),
    [tab],
  );
  const all = [...new Set([...categories, ...(settings.categories || [])])];
  function update() {
    refresh();
    stats.retry();
  }
  return (
    <div className="workspace">
      <aside>
        <h2>إدارة المتجر</h2>
        {Object.entries(tabs).map(([k, l]) => (
          <button
            key={k}
            data-active={tab === k}
            onClick={() => {
              go(k);
              window.scrollTo(0, 0);
            }}
          >
            {l}
          </button>
        ))}
      </aside>
      <section>
        <div className="flex justify-between items-center">
          <h2>{tabs[tab]}</h2>
          <b>{user.name}</b>
        </div>
        {tab === "overview" && (
          <Result state={stats}>
            {(data) => data && <Stats data={data} />}
          </Result>
        )}
        {["overview", "products", "variants", "inventory"].includes(tab) ? (
          <Products mode={tab} refresh={update} categories={all} />
        ) : tab === "orders" ? (
          <Orders admin onChange={update} />
        ) : tab === "messages" ? (
          <Messages />
        ) : ["categories", "settings", "banners"].includes(tab) ? (
          <Settings key={tab} section={tab} categories={all} refresh={update} />
        ) : (
          <Records section={tab} key={tab} />
        )}
      </section>
    </div>
  );
}
function Products({ refresh, categories, mode }) {
  const [term, search] = useState(""),
    [category, filter] = useState(""),
    [preview, view] = useState("");
  const [images, photos] = useState([]),
    [variants, options] = useState([]);
  function reset(p) {
    edit(p);
    view(p?.imageUrl || "");
    photos(
      p?.gallery?.length
        ? p.gallery
        : p
          ? [{ url: p.imageUrl, color: "" }]
          : [],
    );
    options(p?.variants || []);
    set("");
  }
  const [page, turn] = useState(1);
  const [query, commit] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      commit(term.trim());
      turn(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);
  const state = useLoad(
    (signal) =>
      api
        .get("/products", { signal, params: { page, search: query, category } })
        .then((r) => r.data),
    [page, query, category],
  );
  const [item, edit] = useState(null);
  const [error, set] = useState("");
  const [busy, wait] = useState(false);
  const { toast } = useStore();
  async function save(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    body.price = Number(body.price);
    body.stock = variants.length ? 0 : Number(body.stock);
    body.originalPrice = Number(body.originalPrice) || null;
    body.featured = !!body.featured;
    body.gallery = images;
    body.variants = variants.map(
      ({
        id,
        sku,
        color,
        colorHex,
        size,
        stock,
        isActive,
        priceOverride,
        imageUrl,
      }) => ({
        id,
        sku,
        color,
        colorHex,
        size,
        stock: Number(stock),
        isActive,
        priceOverride: Number(priceOverride) || null,
        imageUrl:
          imageUrl ||
          images.find((g) => g.color && g.color.trim() === color?.trim())
            ?.url ||
          null,
      }),
    );
    if (
      item &&
      item.stock &&
      !item.variants.length &&
      variants.length &&
      !confirm(
        "سيحل مخزون الخيارات محل المخزون العام. تأكد من توزيع القطع يدويًا.",
      )
    )
      return;
    if (item) {
      body.expectedStock = item.stock;
      body.expectedVariants = item.variants.map((v) => ({
        id: v.id,
        stock: v.stock,
      }));
    }
    wait(true);
    set("");
    try {
      if (item) await api.put("/products/" + item.id, body);
      else await api.post("/products", body);
      e.target.reset();
      reset(null);

      toast("تم حفظ المنتج");
      state.retry();
      refresh();
    } catch (e) {
      set(message(e));
    } finally {
      wait(false);
    }
  }
  async function remove(p) {
    if (!confirm("حذف " + p.title + "؟")) return;
    wait(true);
    try {
      await api.delete("/products/" + p.id);
      if (item?.id === p.id) reset(null);
      state.retry();
      refresh();
      toast("تم حذف المنتج");
    } catch (e) {
      toast(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-8 items-start">
      <form
        id="productEditor"
        className="panel space-y-4"
        key={item?.id || "new"}
        onSubmit={save}
      >
        <h2>{item ? "تعديل المنتج" : "إضافة منتج"}</h2>
        <label>
          اسم المنتج
          <input name="title" required defaultValue={item?.title} />
        </label>
        <label>
          التصنيف
          <input
            list="categories"
            name="category"
            required
            defaultValue={item?.category}
          />
        </label>
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <label>
          <input
            type="checkbox"
            name="featured"
            defaultChecked={item?.featured}
          />
          منتج مميز
        </label>
        <label>
          السعر قبل الخصم
          <input
            type="number"
            min=".001"
            step=".001"
            name="originalPrice"
            defaultValue={item?.originalPrice}
          />
        </label>
        {Object.entries({
          material: "الخامة",
          care: "العناية",
          sizeGuide: "دليل المقاسات",
        }).map(([k, l]) => (
          <label key={k}>
            {l}
            <textarea name={k} defaultValue={item?.[k] || ""} />
          </label>
        ))}
        <label>
          الوصف
          <textarea
            name="description"
            required
            defaultValue={item?.description}
          />
        </label>
        <label>
          السعر بالدينار
          <input
            name="price"
            type="number"
            required
            min=".001"
            step=".001"
            defaultValue={item?.price}
          />
        </label>
        <label>
          المخزون
          <input
            disabled={!!variants.length}
            name="stock"
            type="number"
            required
            min="0"
            defaultValue={item?.stock}
          />
        </label>
        <label>
          رابط الصورة الرئيسية
          <input
            name="imageUrl"
            type="url"
            required
            dir="ltr"
            value={preview}
            onChange={(e) => {
              view(e.target.value);
              photos([
                { url: e.target.value, color: images[0]?.color || "" },
                ...images.slice(1),
              ]);
            }}
          />
        </label>
        <Media
          images={images}
          setImages={(rows) => {
            photos(rows);
            view(rows[0]?.url || "");
          }}
          variants={variants}
          setVariants={options}
        />
        <Banner error={error} />
        <button disabled={busy} className="btn">
          {busy ? "جار الحفظ…" : "حفظ المنتج"}
        </button>
        {item && (
          <button
            type="button"
            className="ms-5"
            onClick={() => {
              reset(null);
              view("");
              set("");
            }}
          >
            إلغاء
          </button>
        )}
      </form>
      <div>
        <label>
          بحث في المنتجات
          <input value={term} onChange={(e) => search(e.target.value)} />
        </label>
        <label>
          تصفية التصنيف
          <select
            value={category}
            onChange={(e) => {
              turn(1);
              filter(e.target.value);
            }}
          >
            <option value="">الكل</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <Result state={state}>
          {({ products, totalPages }) => (
            <>
              {!products.length && (
                <p className="py-5">لا توجد منتجات مطابقة</p>
              )}
              {products.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 border-b border-stone-200 py-3"
                >
                  <div className="w-16 shrink-0">
                    <Photo item={p} />
                  </div>
                  <div className="flex-1">
                    <b>{p.title}</b>
                    {["variants", "inventory"].includes(mode) &&
                      p.variants.map((v) => (
                        <p key={v.id}>
                          {v.sku} · {v.color} {v.size} · {v.stock}{" "}
                          {v.isActive ? "" : "متوقف"}
                        </p>
                      ))}
                    <p>
                      {money(p.price)} · المخزون {p.stock}
                    </p>
                  </div>
                  <button
                    aria-label="تعديل"
                    disabled={busy}
                    onClick={() => {
                      reset(p);
                      set("");
                      document.getElementById("productEditor").scrollIntoView();
                    }}
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    aria-label="حذف"
                    disabled={busy}
                    onClick={() => remove(p)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
              {(page > 1 || totalPages > 1) && (
                <div className="flex justify-between py-4">
                  <button disabled={page === 1} onClick={() => turn(page - 1)}>
                    السابق
                  </button>
                  <span>
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => turn(page + 1)}
                  >
                    التالي
                  </button>
                </div>
              )}
            </>
          )}
        </Result>
      </div>
    </div>
  );
}
