import { Link, useNavigate } from "react-router-dom";
import { Heart, ImageOff, Minus, Plus, ShoppingBag } from "lucide-react";
import { money, useStore } from "./store";
import { useState } from "react";

export function Banner({ error }) {
  return (
    error && (
      <div role="alert" className="bg-red-50 text-red-800 p-4 rounded-lg my-4">
        {error}
      </div>
    )
  );
}
export function Result({ state, children }) {
  if (state.loading)
    return (
      <div
        aria-label="جار التحميل"
        role="status"
        className="grid grid-cols-2 md:grid-cols-4 gap-5 my-6"
      >
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="bg-stone-100 aspect-square animate-pulse rounded-xl"
          />
        ))}
      </div>
    );
  if (state.error)
    return (
      <>
        <Banner error={state.error} />
        <button className="btn" onClick={state.retry}>
          إعادة المحاولة
        </button>
      </>
    );
  return children(state.data);
}
export function Photo({ item }) {
  const [failed, set] = useState("");
  return failed === item.imageUrl ? (
    <div className="grid place-items-center aspect-square bg-stone-100">
      <ImageOff />
    </div>
  ) : (
    <img
      loading="lazy"
      decoding="async"
      src={item.imageUrl?.replace(
        /(\/uploads\/[a-f0-9-]{36})\.webp$/,
        "$1-thumb.webp",
      )}
      alt={item.title}
      onError={() => set(item.imageUrl)}
      className="w-full aspect-square object-cover transition duration-500 group-hover:scale-105"
    />
  );
}
export function Qty({ value, max, onChange }) {
  return (
    <div className="qty">
      <button
        type="button"
        aria-label="زيادة الكمية"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
      <b>{value}</b>
      <button
        type="button"
        aria-label="تقليل الكمية"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={16} />
      </button>
    </div>
  );
}
export function Like({ id }) {
  const { likes, toggle } = useStore();
  const on = likes.includes(id);
  return (
    <button
      className="like"
      aria-label="المفضلة"
      aria-pressed={on}
      onClick={() => toggle(id)}
    >
      <Heart
        size={19}
        fill={on ? "currentColor" : "none"}
        color={on ? "#ba3424" : "currentColor"}
      />
    </button>
  );
}
export function Grid({ rows }) {
  const { cart, change, toast } = useStore();
  const navigate = useNavigate();
  if (!rows.length) return <Empty title="لا توجد منتجات هنا حاليًا" />;
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 sm:gap-x-6 gap-y-9">
      {rows.map((p) => {
        const n = cart.find((x) => x.productId === p.id)?.quantity || 0;
        return (
          <article key={p.id} className="relative min-w-0">
            <Link className="group block" to={"/products/" + p.id}>
              <div className="rounded-xl overflow-hidden bg-stone-100">
                <Photo item={p} />
              </div>
              <h3 className="mt-3 font-bold sm:text-lg truncate">{p.title}</h3>
            </Link>
            <div className="absolute top-2 left-2 sm:top-4 sm:left-4">
              <Like id={p.id} />
            </div>
            <div className="flex items-center justify-between mt-1">
              <div>
                <strong>{money(p.fromPrice ?? p.price)}</strong>
                {p.originalPrice > (p.fromPrice ?? p.price) && (
                  <del className="block">{money(p.originalPrice)}</del>
                )}
              </div>
              <button
                className="bag"
                aria-label={"إضافة " + p.title}
                disabled={n >= p.stock || n >= 10000}
                onClick={() => {
                  if (p.variants?.length) return navigate("/products/" + p.id);
                  change(p.id, n + 1);
                  toast("تمت الإضافة إلى السلة");
                }}
              >
                <ShoppingBag size={18} />
              </button>
            </div>
            {!p.stock && <span className="text-red-700">نفد المخزون</span>}
          </article>
        );
      })}
    </div>
  );
}
export function Empty({ title }) {
  return (
    <div className="text-center py-16">
      <h2 className="mb-6">{title}</h2>
      <Link className="btn" to="/">
        العودة للمتجر
      </Link>
    </div>
  );
}
