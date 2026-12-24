import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useStore, api, message } from "./store";
import { Address } from "./Checkout";
import { Orders } from "./Account";
export default function Profile() {
  const { user, addresses, setAddresses, login, logout, toast } = useStore();
  const path = useLocation().pathname.split("/")[2] || "profile";
  const [edit, pick] = useState(-1);
  async function save(rows) {
    try {
      await api.put("/account", { addresses: rows });
      setAddresses(rows);
      pick(-1);
      toast("تم حفظ العناوين");
    } catch (e) {
      toast(message(e));
    }
  }
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (path === "addresses") {
      data.zoneId = Number(data.zoneId);
      const next = [...addresses];
      next[edit < 0 ? next.length : edit] = data;
      await save(next);
      e.target.reset();
      return;
    }
    try {
      const r = await api.put("/account/profile", data);
      await login(r.data);
      toast("تم الحفظ");
      if (path === "security") e.target.reset();
    } catch (e) {
      toast(message(e));
    }
  }
  return (
    <div className="workspace">
      <aside>
        <h2>حسابي</h2>
        {Object.entries({
          profile: "بياناتي",
          addresses: "عناويني",
          orders: "طلباتي",
          security: "الأمان",
        }).map(([k, l]) => (
          <Link data-active={path === k} key={k} to={"/account/" + k}>
            {l}
          </Link>
        ))}
        <Link to="/favorites">المفضلة</Link>
        {user?.role === "ADMIN" && (
          <Link to="/admin" className="text-[#c14524] font-semibold">لوحة الإدارة</Link>
        )}
        <button onClick={logout}>تسجيل الخروج</button>
      </aside>
      <section key={path}>
        {path === "orders" ? (
          <Orders />
        ) : path === "security" && user.authProvider === "GOOGLE" ? (
          <p>تتم إدارة كلمة المرور عبر Google</p>
        ) : (
          <form onSubmit={submit} className="panel space-y-5">
            {path === "addresses" ? (
              <>
                {addresses.map((a, i) => (
                  <div key={i} className="flex gap-3 flex-wrap border-b py-3">
                    {a.city} · {a.street} · {a.phone}
                    {i === 0 ? (
                      <strong>افتراضي</strong>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          save([a, ...addresses.filter((x) => x !== a)])
                        }
                      >
                        تعيين افتراضي
                      </button>
                    )}
                    <button type="button" onClick={() => pick(i)}>
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirm("حذف العنوان؟") &&
                        save(addresses.filter((x) => x !== a))
                      }
                    >
                      حذف
                    </button>
                  </div>
                ))}
                <h2>{edit < 0 ? "إضافة عنوان" : "تعديل العنوان"}</h2>
                <Address key={edit} value={addresses[edit]} />
              </>
            ) : (
              <>
                {path === "security" ? (
                  <label>
                    كلمة المرور الجديدة
                    <input
                      name="password"
                      type="password"
                      minLength="8"
                      required
                    />
                  </label>
                ) : (
                  <>
                    {user.avatarUrl && (
                      <img
                        className="w-20 rounded-full"
                        src={user.avatarUrl}
                        alt="حسابي"
                      />
                    )}
                    <label>
                      الاسم
                      <input required name="name" defaultValue={user.name} />
                    </label>
                    <label>
                      البريد
                      <input
                        required
                        type="email"
                        name="email"
                        readOnly={user.authProvider === "GOOGLE"}
                        defaultValue={user.email}
                      />
                    </label>
                    <label>
                      رابط الصورة
                      <input
                        name="avatarUrl"
                        type="url"
                        defaultValue={user.avatarUrl}
                      />
                    </label>
                  </>
                )}
                {user.authProvider === "LOCAL" && (
                  <label>
                    كلمة المرور الحالية لتغيير البريد أو كلمة المرور
                    <input
                      type="password"
                      name="current"
                      required={path === "security"}
                    />
                  </label>
                )}
              </>
            )}
            <button className="btn">حفظ</button>
          </form>
        )}
      </section>
    </div>
  );
}
