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
  useMeta(admin ? "لوحة الإدارة | زون ترند" : "حسابي | زون ترند", "", true);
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
  faq: "الأسئلة الشائعة",
};
const fallback = {
  about: "زون ترند علامة أزياء أردنية ناشئة تقدّم تصاميم مختارة بعناية تجمع بين البساطة والهوية العصرية. رؤيتنا أن يشعر كل عميل بالثقة في إطلالته، ورسالتنا تقديم تجربة تسوق واضحة ومحترمة من الاختيار حتى الاستلام. قيمنا: جودة الاختيار، وضوح المعلومات، واحترام العميل.\n\nZone Trend — أسلوبك، هويتك.",
  shipping: "خدمة التوصيل داخل الأردن متاحة للمحافظات المفعّلة من الإدارة. تظهر رسوم التوصيل والمدة التقديرية للمحافظة المختارة أثناء إتمام الطلب قبل التأكيد. لأي تفاصيل إضافية حول منطقة معينة، تواصل معنا قبل الطلب.",
  returns: "نحرص على رضاك. سياسة الاستبدال والاسترجاع تُطبق وفق الشروط المعتمدة والمعلنة من المتجر وحسب حالة المنتج والطلب. للتنسيق، تواصل معنا مع رقم الطلب وسنوضح الخطوات المتاحة.",
  privacy: "نستخدم بياناتك (مثل الاسم، معلومات التواصل، عنوان التوصيل، وتفاصيل الطلب) فقط لتنفيذ الطلبات والتواصل بشأنها وتحسين الخدمة. لا نبيع بياناتك الشخصية. تتم معالجة الدخول عبر Google وفق إعدادات Firebase المعتمدة في المتجر. لطلب الاستفسار أو تحديث البيانات، تواصل معنا عبر البريد الرسمي.",
  terms: "باستخدامك متجر زون ترند فإنك توافق على الشروط المعتمدة. الأسعار بالدينار الأردني، وتأكيد الطلب يخضع لتوفر المخزون ومراجعة البيانات. الدفع عند الاستلام متاح حسب الإعداد المعتمد. تبقى حقوق المستهلك محفوظة وفق القوانين الأردنية النافذة.",
  contact: "يسعدنا تواصلك مع فريق زون ترند للاستفسار عن الطلبات أو المنتجات.",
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
          <div className="flex gap-3 sm:gap-5 items-center relative">
            {user?.role === "ADMIN" && (
              <Link to="/admin" className="hidden md:inline-flex items-center gap-2 border border-stone-300 rounded-full px-3 py-2 text-sm font-medium hover:border-[#c14524] hover:text-[#c14524]">
                <Settings size={16} />
                لوحة الإدارة
              </Link>
            )}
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
                  <Link to="/admin" onClick={() => set(false)} className="text-[#c14524] font-semibold">
                    <Settings />
                    لوحة الإدارة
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
                element={<InfoPage pageKey={k} title={v} />}
              />
            ))}
            <Route
              path="/"
              element={<MetaPage title={(settings.name || "زون ترند") + " | متجر أزياء أردني"} description="زون ترند متجر أزياء أردني ناشئ. تسوق قطع مختارة بعناية."><Home facets={state.data} categories={categories} /></MetaPage>}
            />
            <Route path="/products/:id" element={<Details key={pathname} />} />
            <Route path="/favorites" element={<MetaPage title="المفضلة | زون ترند" noindex><Favorites /></MetaPage>} />
            <Route path="/cart" element={<MetaPage title="السلة | زون ترند" noindex><Cart /></MetaPage>} />
            <Route
              path="/checkout"
              element={
                <Guard>
                  <MetaPage title="إتمام الطلب | زون ترند" noindex><Cart checkout /></MetaPage>
                </Guard>
              }
            />
            <Route path="/login" element={<MetaPage title="تسجيل الدخول | زون ترند" noindex><Auth key="login" /></MetaPage>} />
            <Route
              path="/register"
              element={<MetaPage title="إنشاء حساب | زون ترند" noindex><Auth key="register" register /></MetaPage>}
            />
            <Route
              path="/orders"
              element={
                <Guard>
                  <MetaPage title="طلباتي | زون ترند" noindex><Orders /></MetaPage>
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
              element={<NotFoundPage />}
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
  const email = s.email || "trendzne6@gmail.com";
  return (
    <div className="flex flex-wrap gap-3 py-4 text-sm">
      {s.phone && <a href={"tel:" + s.phone}>{s.phone}</a>}
      <a href={"mailto:" + email}>{email}</a>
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

function useMeta(title, description, noindex = false) {
  useEffect(() => {
    document.title = title;
    const set = (name, content, attr = "name") => {
      let el = document.head.querySelector(`meta[${attr}="${name}"]`);
      if (!el) { el = document.createElement("meta"); el.setAttribute(attr, name); document.head.appendChild(el); }
      el.setAttribute("content", content);
    };
    if (description) { set("description", description); set("og:description", description, "property"); }
    set("og:title", title, "property");
    set("robots", noindex ? "noindex,nofollow" : "index,follow");
  }, [title, description, noindex]);
}

function MetaPage({ title, description="", noindex=false, children }) {
  useMeta(title, description, noindex);
  return children;
}

function NotFoundPage() {
  useMeta("الصفحة غير موجودة | زون ترند", "الصفحة المطلوبة غير موجودة.", true);
  return (
    <section className="panel max-w-2xl mx-auto text-center space-y-4">
      <p className="text-sm text-stone-500">404</p>
      <h2>الصفحة غير موجودة</h2>
      <p>الرابط الذي فتحته غير متاح. يمكنك العودة للمتجر أو التواصل معنا.</p>
      <div className="flex gap-4 justify-center">
        <Link className="btn inline-flex" to="/">العودة للمتجر</Link>
        <Link className="underline py-3" to="/contact">تواصل معنا</Link>
      </div>
    </section>
  );
}

function InfoPage({ pageKey, title }) {
  const { settings } = useStore();
  const name = settings.name || "زون ترند";
  const desc = {
    about: "تعرف على زون ترند، علامة أزياء أردنية ناشئة.",
    contact: "تواصل مع فريق زون ترند.",
    shipping: "معلومات التوصيل داخل الأردن.",
    returns: "سياسة الاستبدال والاسترجاع.",
    privacy: "سياسة الخصوصية وحماية البيانات.",
    terms: "شروط استخدام متجر زون ترند.",
    faq: "أسئلة شائعة حول الطلبات والتوصيل.",
  }[pageKey];
  useMeta(`${title} | ${name}`, desc);
  const body = settings[pageKey] || fallback[pageKey] || "";
  return (
    <section className="panel max-w-3xl mx-auto space-y-5">
      <p className="text-sm text-stone-500"><Link to="/">الرئيسية</Link> / {title}</p>
      <h2>{title}</h2>
      {pageKey === "about" && (
        <div className="space-y-4 whitespace-pre-line">
          <p>{body}</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {["جودة الاختيار","وضوح التجربة","احترام العميل"].map((v)=> <div key={v} className="border border-stone-200 rounded-xl p-4 text-center font-medium">{v}</div>)}
          </div>
          <div className="flex gap-4 flex-wrap">
            <Link className="btn inline-flex" to="/">تسوق الآن</Link>
            <Link className="underline py-3" to="/contact">تواصل معنا</Link>
          </div>
        </div>
      )}
      {pageKey === "contact" && <ContactPage body={body} />}
      {pageKey === "faq" && <FaqPage items={Array.isArray(settings.faq) && settings.faq.length ? settings.faq : [
        {q:"كيف أؤكد الطلب؟",a:"اختر المنتج والمقاس، ثم أكمل بيانات التوصيل وأكد الطلب. سيظهر لك رقم الطلب بعد التأكيد."},
        {q:"ما طرق الدفع المتاحة؟",a:"الدفع عند الاستلام متاح حسب الإعداد المعتمد في المتجر."},
        {q:"كيف أعرف رسوم التوصيل؟",a:"تظهر رسوم التوصيل والمدة التقديرية حسب المحافظة المختارة أثناء إتمام الطلب قبل التأكيد."},
        {q:"كيف أتواصل بخصوص طلب؟",a:"استخدم نموذج التواصل وأضف رقم الطلب إن وجد، أو راسلنا على البريد الرسمي."},
      ]} />}
      {!["about","contact","faq"].includes(pageKey) && <p className="whitespace-pre-line leading-8">{body}</p>}
      {pageKey !== "contact" && <Contacts />}
    </section>
  );
}

function ContactPage({ body }) {
  const { settings, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const email = settings.email || "trendzne6@gmail.com";
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (data.orderNumber) data.orderNumber = Number(data.orderNumber); else delete data.orderNumber;
    if (!data.phone) delete data.phone;
    setBusy(true);
    try {
      await api.post("/contact", data);
      form.reset();
      setSent(true);
      toast("تم استلام رسالتك");
    } catch (err) {
      toast(err.response?.data?.error || "تعذر إرسال الرسالة");
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-6">
      <p className="whitespace-pre-line leading-8">{body}</p>
      <div className="border border-stone-200 rounded-xl p-4 space-y-2">
        <div>البريد الرسمي: <a className="underline" href={"mailto:"+email}>{email}</a></div>
        {settings.phone && <div>الهاتف: <a className="underline" href={"tel:"+settings.phone}>{settings.phone}</a></div>}
        {settings.whatsapp && <div>واتساب: <a className="underline" href={"https://wa.me/"+settings.whatsapp.replace("+","")}>{settings.whatsapp}</a></div>}
        <a className="btn inline-flex mt-2" href={"mailto:"+email}>إرسال بريد</a>
      </div>
      <form className="space-y-4" onSubmit={submit}>
        <h3 className="text-lg font-semibold">أرسل رسالة</h3>
        {sent && <div className="bg-green-50 text-green-800 p-4 rounded-lg">تم استلام رسالتك وسنتواصل معك عبر البريد.</div>}
        <div className="grid sm:grid-cols-2 gap-4">
          <label>الاسم<input name="name" required maxLength="100" /></label>
          <label>البريد الإلكتروني<input name="email" type="email" dir="ltr" required /></label>
          <label>الهاتف (اختياري)<input name="phone" dir="ltr" maxLength="30" /></label>
          <label>رقم الطلب (اختياري)<input name="orderNumber" type="number" min="1" /></label>
        </div>
        <label>الموضوع<input name="subject" required maxLength="120" /></label>
        <label>الرسالة<textarea name="body" required maxLength="5000" rows="5" /></label>
        <button className="btn" disabled={busy}>{busy ? "جار الإرسال…" : "إرسال الرسالة"}</button>
      </form>
    </div>
  );
}

function FaqPage({ items }) {
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <details key={i} className="border border-stone-200 rounded-xl p-4 bg-white">
          <summary className="cursor-pointer font-medium">{item.q}</summary>
          <p className="mt-3 text-stone-700 leading-8 whitespace-pre-line">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
