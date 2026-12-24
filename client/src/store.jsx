import { endGoogle } from "./firebase";
import axios from "axios";
import { createContext, useContext, useEffect, useRef, useState } from "react";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  timeout: 15000,
});
const key = "zt.token";
api.interceptors.request.use((config) => {
  const token = config.session || localStorage.getItem(key);
  if (
    token &&
    !["/auth/login", "/auth/google", "/auth/register"].includes(config.url)
  )
    config.headers.Authorization = "Bearer " + token;
  return config;
});
api.interceptors.response.use(
  (r) => r,
  (error) => {
    const token = localStorage.getItem(key);
    if (
      token &&
      error.response?.status === 401 &&
      error.config.headers.Authorization === "Bearer " + token
    ) {
      localStorage.removeItem(key);
      window.dispatchEvent(new Event("expired"));
    }
    return Promise.reject(error);
  },
);
export const message = (err) =>
  err.response?.data?.error ||
  err.messageAr ||
  "تعذر الاتصال بالمتجر، تحقق من تشغيل الخادم وحاول مجددًا";
export const money = (n) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(n) + " د.أ";
const Context = createContext(null);
export const useStore = () => useContext(Context);
export const rowKey = (x) => x.productId + ":" + (x.variantId || 0);
function guest(name) {
  try {
    const value = JSON.parse(localStorage.getItem("zt." + name));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
export function Provider({ children }) {
  const [user, setUser] = useState(null);
  const [pending, setPending] = useState(true);
  const [cart, setCart] = useState(() => guest("cart"));
  const [likes, setLikes] = useState(() => guest("likes"));
  const [notice, setNotice] = useState("");
  const timer = useRef();
  function toast(text) {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = setTimeout(() => setNotice(""), 3200);
  }
  const store = useLoad(
    (signal) => api.get("/store", { signal }).then((r) => r.data),
    [],
  );
  const [coupon, setCoupon] = useState("");
  const [mini, showMini] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const queue = useRef(Promise.resolve()),
    sessionRef = useRef(null),
    hydrated = useRef(false);
  async function login({ token, user }) {
    if (!token || !user) return;
    localStorage.setItem(key, token);
    sessionRef.current = token;
    const { data } = await api.get("/account", { session: token });
    if (localStorage.getItem(key) !== token) return;
    const rows = new Map();
    for (const v of [...(data.basket?.cart || []), ...guest("cart")]) {
      const k = rowKey(v);
      rows.set(k, {
        ...v,
        quantity: Math.max(v.quantity, rows.get(k)?.quantity || 0),
      });
    }
    const merged = {
      cart: [...rows.values()],
      likes: [...new Set([...(data.basket?.likes || []), ...guest("likes")])],
    };
    if (guest("cart").length || guest("likes").length)
      await api.put("/account", { basket: merged }, { session: token });
    if (localStorage.getItem(key) !== token) return;
    localStorage.removeItem("zt.cart");
    localStorage.removeItem("zt.likes");
    hydrated.current = true;
    setCart(merged.cart);
    setLikes(merged.likes);
    setAddresses(data.addresses || []);
    setUser(user);
  }
  useEffect(() => {
    if (pending) return;
    if (!user) {
      if (!localStorage.getItem(key)) {
        localStorage.setItem("zt.cart", JSON.stringify(cart));
        localStorage.setItem("zt.likes", JSON.stringify(likes));
      }
      return;
    }
    if (hydrated.current) {
      hydrated.current = false;
      return;
    }
    const session = sessionRef.current;
    if (!session || localStorage.getItem(key) !== session) return;
    queue.current = queue.current
      .then(() => api.put("/account", { basket: { cart, likes } }, { session }))
      .catch((e) => toast(message(e)));
  }, [cart, likes, user, pending]);
  function logout() {
    endGoogle().catch(() => toast("تعذر إنهاء جلسة Google"));
    localStorage.removeItem(key);
    sessionRef.current = null;
    setUser(null);
    setAddresses([]);
    setCart([]);
    setLikes([]);
    setCoupon("");
    showMini(false);
    sessionStorage.removeItem("zt.checkout");
  }
  useEffect(() => {
    const expired = () => {
      logout();
      toast("انتهت الجلسة، سجّل الدخول من جديد");
    };
    const other = (e) => {
      if (e.key === key || e.key === null) location.reload();
    };
    window.addEventListener("storage", other);
    window.addEventListener("expired", expired);
    if (localStorage.getItem(key))
      api
        .get("/auth/me")
        .then((r) =>
          login({ token: localStorage.getItem(key), user: r.data.user }),
        )
        .catch((e) => toast(message(e)))
        .finally(() => setPending(false));
    else setPending(false);
    return () => {
      window.removeEventListener("expired", expired);
      window.removeEventListener("storage", other);
      clearTimeout(timer.current);
    };
  }, []);
  function change(id, quantity, variantId) {
    setCart((rows) =>
      [
        ...rows.filter(
          (x) => rowKey(x) !== rowKey({ productId: id, variantId }),
        ),
        ...(quantity ? [{ productId: id, quantity, variantId }] : []),
      ].sort((a, b) => a.productId - b.productId),
    );
  }
  function toggle(id) {
    setLikes((rows) =>
      rows.includes(id) ? rows.filter((v) => v !== id) : [...rows, id],
    );
  }
  return (
    <Context.Provider
      value={{
        user,
        addresses,
        setAddresses,
        mini,
        showMini,
        coupon,
        setCoupon,
        settings: store.data?.settings || {},
        zones: store.data?.zones || [],
        reload: store.retry,
        pending,
        login,
        logout,
        cart,
        change,
        clear: () => {
          setCart([]);
          setCoupon("");
          showMini(false);
        },
        likes,
        toggle,
        toast,
      }}
    >
      {children}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}

export function useLoad(load, deps) {
  const [rev, bump] = useState(0);
  const [state, set] = useState({ loading: true });
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    set({ loading: true });
    load(signal)
      .then((data) => {
        if (!signal.aborted) set({ data });
      })
      .catch((e) => {
        if (!signal.aborted) set({ error: message(e) });
      });
    return () => controller.abort();
  }, [...deps, rev]);
  return { ...state, retry: () => bump((x) => x + 1) };
}
export async function lookup(ids, signal) {
  const batches = [];
  for (let i = 0; i < ids.length; i += 100)
    batches.push(
      api
        .post("/products/lookup", ids.slice(i, i + 100), { signal })
        .then((r) => r.data.products),
    );
  return (await Promise.all(batches)).flat();
}
