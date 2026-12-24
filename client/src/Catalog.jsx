import { useState, useEffect, useRef } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Search,
  SlidersHorizontal,
  Share2,
  ZoomIn,
} from "lucide-react";
import { api, lookup, money, useLoad, useStore } from "./store";
import { Grid, Like, Photo, Qty, Result } from "./ui";
import { Drawer } from "./Checkout";
const fields = {
  category: "التصنيف",
  size: "المقاس",
  color: "اللون",
  min: "السعر من",
  max: "السعر حتى",
  available: "المتوفر فقط",
  sale: "التخفيضات",
  search: "البحث",
};
function Collection({ title, params }) {
  const s = useLoad(
    (signal) =>
      api
        .get("/products", { signal, params: { ...params, limit: 4 } })
        .then((r) => r.data.products),
    [],
  );
  return s.data?.length ? (
    <section className="collection">
      <h2>{title}</h2>
      <Grid rows={s.data} />
    </section>
  ) : null;
}
export function Home({ categories, facets }) {
  const { settings } = useStore();
  const [params, set] = useSearchParams();
  const q = Object.fromEntries(params),
    page = Number(q.page) || 1;
  const [open, drawer] = useState(false),
    [term, type] = useState(q.search || ""),
    [slide, turn] = useState(0);
  const campaigns = settings.banners?.filter(Boolean) || [];
  const state = useLoad(
    (signal) => api.get("/products", { params: q, signal }).then((r) => r.data),
    [params.toString()],
  );
  function filter(values) {
    const data = { ...q, page: 1, ...values };
    set(
      Object.fromEntries(
        Object.entries(data).filter(
          ([k, v]) => v && !(k === "page" && Number(v) === 1),
        ),
      ),
    );
  }
  useEffect(() => type(q.search || ""), [q.search]);
  useEffect(() => {
    if (term.trim() === (q.search || "")) return;
    const t = setTimeout(() => filter({ search: term.trim() }), 350);
    return () => clearTimeout(t);
  }, [term, q.search]);
  const home = !params.toString();
  return (
    <>
      {home && (
        <section className="hero">
          <img
            src={campaigns[slide] || "/campaign.webp"}
            alt="تشكيلة زون ترند"
          />
          <div className="copy">
            <div className="eyebrow">ZONE TREND</div>
            <h1>
              {settings.headline || (
                <>
                  ستايلك،
                  <br />
                  بطريقتك<span>.</span>
                </>
              )}
            </h1>
            <button
              className="btn"
              onClick={() => document.getElementById("shop").scrollIntoView()}
            >
              تسوّق الآن <ArrowLeft size={19} />
            </button>
          </div>
          {campaigns.length > 1 && (
            <button
              className="absolute bottom-4 left-4 bg-white p-3"
              onClick={() => turn((slide + 1) % campaigns.length)}
              aria-label="الحملة التالية"
            >
              <ChevronLeft />
            </button>
          )}
        </section>
      )}
      <section id="shop">
        <div className="toolbar">
          <h2>{q.search ? "نتائج البحث" : q.category || "أحدث القطع"}</h2>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              filter({ search: term.trim() });
            }}
          >
            <input
              aria-label="بحث"
              type="search"
              name="term"
              placeholder="ابحث عن قطعة…"
              value={term}
              maxLength={200}
              list="suggest"
              onChange={(e) => type(e.target.value)}
            />
            <datalist id="suggest">
              {term &&
                state.data?.products
                  .slice(0, 6)
                  .map((p) => <option key={p.id} value={p.title} />)}
            </datalist>
            <button aria-label="تنفيذ البحث">
              <Search size={18} />
            </button>
          </form>
          <button
            className="flex gap-2 items-center"
            onClick={() => drawer(true)}
          >
            <SlidersHorizontal size={18} />
            تصفية
          </button>
          <select
            className="sort"
            aria-label="ترتيب"
            value={q.sort || "new"}
            onChange={(e) =>
              filter({ sort: e.target.value === "new" ? "" : e.target.value })
            }
          >
            <option value="new">الأحدث</option>
            <option value="asc">الأقل سعرًا</option>
            <option value="desc">الأعلى سعرًا</option>
            <option value="sold">الأكثر مبيعًا</option>
          </select>
        </div>
        <div className="chips my-5">
          {["", ...categories].map((c) => (
            <button
              key={c}
              aria-pressed={(q.category || "") === c}
              onClick={() => filter({ category: c })}
            >
              {c || "الكل"}
            </button>
          ))}
        </div>
        {!home && (
          <div className="flex gap-4 flex-wrap mb-5">
            {Object.keys(fields).map(
              (k) =>
                q[k] && (
                  <button key={k} onClick={() => filter({ [k]: "" })}>
                    {fields[k]} {q[k] === "true" ? "" : q[k]} ×
                  </button>
                ),
            )}
            <button
              className="underline"
              onClick={() => {
                type("");
                set({});
              }}
            >
              مسح الكل
            </button>
          </div>
        )}
        {open && (
          <Drawer close={() => drawer(false)}>
            <h2>تصفية القطع</h2>
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                filter({
                  available: "",
                  sale: "",
                  ...Object.fromEntries(new FormData(e.target)),
                });
                drawer(false);
              }}
            >
              {["size", "color"].map((k) => (
                <label key={k}>
                  {fields[k]}
                  <select name={k} defaultValue={q[k]}>
                    <option value="">الكل</option>
                    {facets?.[k + "s"]?.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              {["min", "max"].map((k) => (
                <label key={k}>
                  {fields[k]}
                  <input
                    type="number"
                    step=".001"
                    min="0"
                    name={k}
                    defaultValue={q[k]}
                  />
                </label>
              ))}
              {["available", "sale"].map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    name={k}
                    value="true"
                    defaultChecked={!!q[k]}
                  />
                  {fields[k]}
                </label>
              ))}
              <button className="btn">عرض النتائج</button>
            </form>
          </Drawer>
        )}
        <Result state={state}>
          {(d) => (
            <>
              <Grid rows={d.products} />
              {(page > 1 || d.totalPages > 1) && (
                <div className="flex gap-4 justify-center my-8">
                  <button
                    aria-label="السابق"
                    disabled={page === 1}
                    onClick={() => filter({ page: page - 1 })}
                  >
                    <ChevronRight />
                  </button>
                  {page} / {d.totalPages}
                  <button
                    aria-label="التالي"
                    disabled={page >= d.totalPages}
                    onClick={() => filter({ page: page + 1 })}
                  >
                    <ChevronLeft />
                  </button>
                </div>
              )}
            </>
          )}
        </Result>
      </section>
      {home && (
        <>
          <Collection title="اختيارات المتجر" params={{ featured: true }} />
          <Collection
            title="الأكثر مبيعًا"
            params={{ best: true, sort: "sold" }}
          />
          <Collection title="أسعار مخفّضة" params={{ sale: true }} />
        </>
      )}
    </>
  );
}
export function Details() {
  const { id } = useParams();
  const s = useLoad(
    (signal) =>
      api.get("/products/" + id, { signal }).then((r) => r.data.product),
    [id],
  );
  return <Result state={s}>{(p) => <Piece p={p} />}</Result>;
}
function Piece({ p }) {
  const { cart, change, settings, toast } = useStore(),
    navigate = useNavigate();
  const [color, choose] = useState(""),
    [size, pick] = useState(""),
    [quantity, count] = useState(1),
    [index, turn] = useState(0);
  const zoom = useRef(),
    touch = useRef();
  const variants = p.variants.filter((v) => v.isActive);
  const colors = [...new Set(variants.map((v) => v.color))];
  const options = variants.filter((v) => v.color === color);
  const v = options.find((v) => v.size === size);
  const price = v?.priceOverride ?? p.price;
  const selected = !p.variants.length || v;
  const stock = v?.stock ?? p.stock;
  const n =
    cart.find((x) => x.productId === p.id && x.variantId === v?.id)?.quantity ||
    0;
  const max = Math.min(10000, stock) - n;
  const images = [
    ...new Set(
      [
        v?.imageUrl,
        ...options.map((v) => v.imageUrl),
        ...(!color ? [p.imageUrl] : []),
        ...(p.gallery || [])
          .filter((g) => !g.color || !color || g.color === color)
          .map((g) => g.url),
        ...(!p.gallery?.length ? [p.imageUrl] : []),
      ].filter(Boolean),
    ),
  ];
  const src = images[index] || images[0];
  const move = (d) => turn((index + d + images.length) % images.length);
  function add(buy) {
    change(p.id, n + quantity, v?.id);
    count(1);
    toast("تمت الإضافة إلى السلة");
    if (buy) navigate("/checkout");
  }
  return (
    <>
      <section className="piece">
        <div>
          <button
            aria-label="تكبير الصورة"
            className="relative block w-full"
            onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              const d = e.changedTouches[0].clientX - touch.current;
              if (Math.abs(d) > 40) move(Math.sign(d));
            }}
            onClick={() => zoom.current.showModal()}
          >
            <img className="cover" src={src} alt={p.title} />
            <ZoomIn className="absolute left-4 bottom-4" />
          </button>
          <dialog
            className="m-auto max-h-[95vh]"
            ref={zoom}
            onClick={() => zoom.current.close()}
          >
            <img src={src} alt={p.title} />
            <button className="absolute top-3 left-3 bg-white p-2">
              إغلاق
            </button>
          </dialog>
          {images.length > 1 && (
            <div className="flex gap-2 flex-wrap my-3">
              {images.map((url, i) => (
                <button
                  key={url}
                  className="w-16"
                  aria-pressed={i === index}
                  onClick={() => turn(i)}
                >
                  <Photo item={{ title: p.title, imageUrl: url }} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-5">
          <Link to={"/?category=" + encodeURIComponent(p.category)}>
            {p.category}
          </Link>
          <h2>{p.title}</h2>
          <strong className="text-2xl">{money(price)}</strong>{" "}
          {p.originalPrice > price && <del>{money(p.originalPrice)}</del>}
          <p>{p.description}</p>
          {!!colors.length && (
            <>
              <b>اللون</b>
              <div className="choices">
                {colors.map((c) => (
                  <button
                    key={c}
                    aria-pressed={c === color}
                    onClick={() => {
                      choose(c);
                      pick("");
                      count(1);
                      turn(0);
                    }}
                  >
                    <span
                      style={{
                        background: variants.find((v) => v.color === c)
                          .colorHex,
                      }}
                    />
                    {c}
                  </button>
                ))}
              </div>
              {color && (
                <>
                  <b>المقاس</b>
                  <div className="choices">
                    {options.map((o) => (
                      <button
                        key={o.id}
                        disabled={!o.stock}
                        aria-pressed={size === o.size}
                        onClick={() => {
                          pick(o.size);
                          turn(0);
                          count(1);
                        }}
                      >
                        {o.size}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          <p>
            {!stock
              ? "نفد المخزون"
              : selected
                ? "متوفر · " + stock
                : "اختر اللون والمقاس"}
          </p>
          {selected && max > 0 && (
            <Qty value={quantity} max={max} onChange={count} />
          )}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              className="btn"
              disabled={!selected || quantity > max}
              onClick={() => add(false)}
            >
              أضف للسلة
            </button>
            <button
              className="btn secondary"
              disabled={!selected || quantity > max}
              onClick={() => add(true)}
            >
              شراء الآن
            </button>
            <Like id={p.id} />
            <button
              aria-label="مشاركة"
              onClick={async () => {
                try {
                  if (navigator.share)
                    await navigator.share({ url: location.href });
                  else {
                    await navigator.clipboard.writeText(location.href);
                    toast("نُسخ الرابط");
                  }
                } catch {
                  toast("تعذرت المشاركة");
                }
              }}
            >
              <Share2 size={19} />
            </button>
          </div>
          {n > 0 && (
            <Link className="underline" to="/cart">
              عرض السلة ({n})
            </Link>
          )}
          {Object.entries({
            "دليل المقاسات": p.sizeGuide,
            الخامة: p.material,
            العناية: p.care,
            التوصيل: settings.shipping,
            الاستبدال: settings.returns,
          }).map(
            ([k, t]) =>
              t && (
                <details key={k}>
                  <summary>{k}</summary>
                  <p className="whitespace-pre-line">{t}</p>
                </details>
              ),
          )}
        </div>
      </section>
      <Similar item={p} />
    </>
  );
}
export function Favorites() {
  const { likes } = useStore();
  const state = useLoad((signal) => lookup(likes, signal), [likes.join(",")]);
  return (
    <>
      <h2>المفضلة</h2>
      <Result state={state}>
        {(rows) => <Grid rows={rows.filter((p) => likes.includes(p.id))} />}
      </Result>
    </>
  );
}
function Similar({ item }) {
  const state = useLoad(
    (signal) =>
      api
        .get("/products", {
          params: { category: item.category, limit: 5 },
          signal,
        })
        .then((r) =>
          r.data.products.filter((p) => p.id !== item.id).slice(0, 4),
        ),
    [item.id],
  );
  return state.data?.length ? (
    <section className="mt-16">
      <h2>قطع مشابهة</h2>
      <Grid rows={state.data} />
    </section>
  ) : null;
}
