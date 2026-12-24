import { useState } from "react";
import { api, message, useStore } from "./store";
export function Upload({ done, multiple = true }) {
  const [progress, set] = useState(null);
  const { toast } = useStore();
  async function send(files) {
    if (progress !== null || !files.length) return;
    set(0);
    try {
      const results = [];
      for (const f of [...files].slice(0, multiple ? 25 : 1)) {
        if (f.size > 8388608) return toast("حجم الصورة أكبر من ٨ ميغابايت");
        const { data } = await api.post("/media", f, {
          headers: { "Content-Type": f.type },
          onUploadProgress: (e) =>
            set(
              Math.round(
                (100 * (results.length + e.loaded / f.size)) / files.length,
              ),
            ),
        });
        results.push(data.url);
      }
      done(results);
      toast("تم رفع الصور، احفظ التعديلات");
    } catch (e) {
      toast(message(e));
    } finally {
      set(null);
    }
  }
  return (
    <div
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        send(e.dataTransfer.files);
      }}
    >
      اسحب الصور أو اختر من الجهاز
      <input
        type="file"
        disabled={progress !== null}
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        onChange={(e) => {
          send([...e.target.files]);
          e.target.value = "";
        }}
      />
      {progress != null && <progress max="100" value={progress} />}
    </div>
  );
}
export function Media({ images, setImages, variants, setVariants }) {
  function patch(i, newData) {
    setVariants(variants.map((v, j) => (j === i ? { ...v, ...newData } : v)));
  }
  return (
    <>
      <Upload
        done={(urls) =>
          setImages([...images, ...urls.map((url) => ({ url, color: "" }))])
        }
      />
      {images.map((g, i) => (
        <div className="border-b py-3" key={g.url}>
          <img
            src={g.url}
            className="w-24"
            alt={i ? "صورة إضافية" : "الرئيسية"}
          />
          <label>
            اللون المرتبط
            <input
              value={g.color}
              onChange={(e) =>
                setImages(
                  images.map((v, j) =>
                    i === j ? { ...v, color: e.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <div className="actions">
            {i > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setImages([g, ...images.filter((v) => v !== g)])
                  }
                >
                  جعلها رئيسية
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = images.slice();
                    next.splice(i, 1);
                    next.splice(i - 1, 0, g);
                    setImages(next);
                  }}
                >
                  تقديم
                </button>
              </>
            ) : (
              <b>الرئيسية</b>
            )}
            <button
              type="button"
              onClick={() => {
                setImages(images.filter((v) => v !== g));
                setVariants(
                  variants.map((v) =>
                    v.imageUrl === g.url ? { ...v, imageUrl: null } : v,
                  ),
                );
              }}
            >
              إزالة
            </button>
          </div>
          <details>
            <summary>استبدال الصورة</summary>
            <Upload
              multiple={false}
              done={([url]) => {
                setImages(images.map((x) => (x === g ? { ...g, url } : x)));
                setVariants(
                  variants.map((v) =>
                    v.imageUrl === g.url ? { ...v, imageUrl: url } : v,
                  ),
                );
              }}
            />
          </details>
        </div>
      ))}
      <h3>المقاسات والألوان</h3>
      <datalist id="sizes">
        {["XS", "S", "M", "L", "XL", "XXL", "XXXL", "One Size"].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
      {variants.map((v, i) => (
        <fieldset key={i} className="bg-stone-50 p-3 space-y-2">
          {Object.entries({
            sku: "SKU",
            size: "المقاس",
            color: "اللون",
            colorHex: "درجة اللون",
            stock: "الكمية",
            priceOverride: "سعر خاص",
          }).map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                list={k === "size" ? "sizes" : undefined}
                type={
                  k === "colorHex"
                    ? "color"
                    : ["stock", "priceOverride"].includes(k)
                      ? "number"
                      : "text"
                }
                min={k === "stock" ? 0 : 0.001}
                step={k === "priceOverride" ? 0.001 : 1}
                required={k !== "priceOverride"}
                value={v[k] ?? ""}
                onChange={(e) => patch(i, { [k]: e.target.value })}
              />
            </label>
          ))}
          <label>
            الصورة
            <select
              value={v.imageUrl || ""}
              onChange={(e) => patch(i, { imageUrl: e.target.value || null })}
            >
              <option value="">حسب اللون</option>
              {images.map((g, j) => (
                <option value={g.url} key={j}>
                  {j + 1} {g.color}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={v.isActive}
              onChange={(e) => patch(i, { isActive: e.target.checked })}
            />
            متاح للبيع
          </label>
          {!v.id && (
            <button
              type="button"
              onClick={() => setVariants(variants.filter((x) => x !== v))}
            >
              إزالة الخيار
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="underline"
        onClick={() =>
          setVariants([
            ...variants,
            { colorHex: "#222222", stock: 0, isActive: true },
          ])
        }
      >
        إضافة مقاس ولون +
      </button>
    </>
  );
}
