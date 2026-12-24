import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useLocation,
  Navigate,
} from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import {
  Heart,
  LogOut,
  ShoppingBag,
  UserRound,
  Package,
  Settings,
} from "lucide-react";
import "@fontsource-variable/cairo";
import "./styles.css";
import { Provider, api, useLoad, useStore } from "./store";
import { Home, Details, Favorites } from "./Catalog";
import { Cart, Drawer } from "./Checkout";
const Profile = lazy(() => import("./Profile"));
import { Auth, Orders } from "./Account";
const Admin = lazy(() => import("./Admin"));
import { Empty } from "./ui";

function Guard({ admin, children }) {
  const { user } = useStore();
  const loc = useLocation();
  if (!user)
    return <Navigate replace to="/login" state={{ from: loc.pathname }} />;
  if (admin && user.role !== "ADMIN")
    return <Empty title="هذه الصفحة مخصصة للإدارة" />;
  return children;
}

export const pages = {
  about: "من نحن",
  contact: "تواصل معنا",
  shipping: "التوصيل",
  returns: "الاستبدال والاسترجاع",
  privacy: "الخصوصية",
  terms: "الشروط",
};
function App() {
  const { user, pending, cart, logout, likes, mini, showMini, settings } =
    useStore();
  const { pathname, search } = useLocation();
  const [open, set] = useState(false);
  const state = useLoad(
    (signal) => api.get("/products/categories", { signal }).then((r) => r.data),
    [],
  );
  const categories = state.data?.categories || [];
  const active = new URLSearchParams(search).get("category");
  useEffect(() => {
    set(false);
    showMini(false);
    window.scrollTo(0, 0);
  }, [pathname, search]);
  if (pending)
    return (
      <div role="status" className="text-center mt-24 animate-pulse">
        جار فتح المتجر…
      </div>
    );
  return (
    <>
      {settings.announcement && (
        <div className="announcement">{settings.announcement}</div>
      )}
      {mini && (
        <Drawer close={() => showMini(false)}>
          <Cart mini />
        </Drawer>
      )}
      <header>
        <div className="wrap head">
          <Link to="/" className="brand">
            {settings.logo ? (
              <img className="h-10 max-w-24" src={settings.logo} alt="" />
            ) : (
              <svg viewBox="0 0 42 36" width="39" aria-hidden="true">
                <path
                  d="M7 2H40L34 10H2ZM29 12 13 32H2L18 12ZM17 33 24 24H39L33 33Z"
                  fill="currentColor"
                />
              </svg>
            )}
            {settings.name || "زون ترند"}
          </Link>
          <nav>
            <Link
              className={pathname === "/" && !active ? "current" : ""}
              to="/"
            >
              الرئيسية
            </Link>
            {categories.slice(0, 3).map((c) => (
              <Link
                key={c}
                className={active === c ? "current" : ""}
                to={"/?category=" + encodeURIComponent(c)}
              >
                {c}
              </Link>
            ))}
          </nav>
          <div className="flex gap-4 sm:gap-6 items-center relative">
            <Link
              aria-label="السلة"
              onClick={(e) => {
                if (cart.length && pathname !== "/cart") {
                  e.preventDefault();
                  showMini(true);
                }
              }}
              className="relative"
              to="/cart"
            >
              <ShoppingBag />
              {!!cart.length && (
                <i>{cart.reduce((n, x) => n + x.quantity, 0)}</i>
              )}
            </Link>
            <Link aria-label="المفضلة" className="relative" to="/favorites">
              <Heart />
              {!!likes.length && <i>{likes.length}</i>}
            </Link>
            {!user ? (
              <Link aria-label="تسجيل الدخول" to="/login">
                <UserRound />
              </Link>
            ) : (
              <button
                aria-label="حسابي"
                aria-expanded={open}
                onClick={() => set(!open)}
              >
                {user.avatarUrl ? (
                  <img
                    className="size-8 rounded-full"
                    src={user.avatarUrl}
                    alt=""
                  />
                ) : (
                  <UserRound />
                )}
              </button>
            )}
            {open && user && (
              <div className="menu">
                <Link to="/account">{user.name} · حسابي</Link>
                <Link to="/orders" onClick={() => set(false)}>
                  <Package />
                  طلباتي
                </Link>
                {user.role === "ADMIN" && (
                  <Link to="/admin" onClick={() => set(false)}>
                    <Settings />
                    لوحة التحكم
                  </Link>
                )}
                <button
                  onClick={() => {
                    logout();
                    set(false);
                  }}
                >
                  <LogOut />
                  تسجيل الخروج
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="wrap min-h-[70vh]" onClick={() => set(false)}>
        <Suspense fallback={<p>جار التحميل…</p>}>
          <Routes>
            <Route
              path="/account/*"
              element={
                <Guard>
                  <Profile />
                </Guard>
              }
            />
            {Object.entries(pages).map(([k, v]) => (
              <Route
                key={k}
                path={"/" + k}
                element={
                  <section className="panel max-w-3xl mx-auto whitespace-pre-line">
                    <h2>{v}</h2>
                    <p>{settings[k] || "المحتوى قيد الإعداد"}</p>
                    {k === "contact" && <Contacts />}
                  </section>
                }
              />
            ))}
            <Route
              path="/"
              element={<Home facets={state.data} categories={categories} />}
            />
            <Route path="/products/:id" element={<Details key={pathname} />} />
            <Route path="/favorites" element={<Favorites />} />
            <Route path="/cart" element={<Cart />} />
            <Route
              path="/checkout"
              element={
                <Guard>
                  <Cart checkout />
                </Guard>
              }
            />
            <Route path="/login" element={<Auth key="login" />} />
            <Route
              path="/register"
              element={<Auth key="register" register />}
            />
            <Route
              path="/orders"
              element={
                <Guard>
                  <Orders />
                </Guard>
              }
            />
            <Route
              path="/admin"
              element={
                <Guard admin>
                  <Admin categories={categories} refresh={state.retry} />
                </Guard>
              }
            />
            <Route
              path="*"
              element={<Empty title="404 · الصفحة غير موجودة" />}
            />
          </Routes>
        </Suspense>
      </main>
      <footer>
        <div className="wrap">
          <div>
            <b>{settings.name || "زون ترند"} / ZONE TREND</b>
            <Contacts />
          </div>
          <div>
            {Object.entries(pages).map(([k, v]) => (
              <Link key={k} to={"/" + k}>
                {v}
              </Link>
            ))}
          </div>
          <Link to="/orders">طلباتي</Link>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Provider>
      <App />
    </Provider>
  </BrowserRouter>,
);

function Contacts() {
  const { settings: s } = useStore();
  return (
    <div className="flex flex-wrap gap-3 py-4">
      {s.phone && <a href={"tel:" + s.phone}>{s.phone}</a>}
      {s.email && <a href={"mailto:" + s.email}>{s.email}</a>}
      {s.whatsapp && (
        <a href={"https://wa.me/" + s.whatsapp.replace("+", "")}>واتساب</a>
      )}
      {["instagram", "facebook", "tiktok"].map(
        (k) =>
          s[k] && (
            <a key={k} href={s[k]}>
              {k}
            </a>
          ),
      )}
    </div>
  );
}
