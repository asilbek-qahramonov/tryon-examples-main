"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { PRODUCT_LIMITS, Product } from "@/lib/products";
import { DeliveryPanel, KeysPanel, PasswordPanel, useAdminSettings } from "@/components/AdminSettings";
import { OrdersPanel, useAdminOrders } from "@/components/AdminOrders";
import { TelegramPanel } from "@/components/AdminTelegram";

interface Session {
  configured: boolean;
  authenticated: boolean;
  autoPrompt: boolean;
}

interface FormState {
  name: string;
  price: string;
  prompt: string;
}

const EMPTY_FORM: FormState = { name: "", price: "", prompt: "" };

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") return data.error;
  } catch {
    // not JSON
  }
  return `Xatolik (${res.status})`;
}

// Mirrors the server-side checks so the admin sees mistakes before saving.
function validate(form: FormState, file: File | null, isNew: boolean): string | null {
  if (!form.name.trim()) return "Mahsulot nomini yozing";
  if (form.name.trim().length > PRODUCT_LIMITS.nameMax) {
    return `Nom ${PRODUCT_LIMITS.nameMax} belgidan oshmasligi kerak`;
  }
  if (!/^\d+([.,]\d{1,2})?$/.test(form.price.trim())) {
    return "Narx musbat son bo'lishi kerak (masalan 49 yoki 49.90)";
  }
  const prompt = form.prompt.trim();
  if (prompt.length < PRODUCT_LIMITS.promptMin) {
    return `Prompt kamida ${PRODUCT_LIMITS.promptMin} belgi bo'lishi kerak`;
  }
  if (prompt.length > PRODUCT_LIMITS.promptMax) {
    return `Prompt ${PRODUCT_LIMITS.promptMax} belgidan oshmasligi kerak`;
  }
  if (isNew && !file) return "Mahsulot rasmini tanlang";
  if (file) {
    if (!(PRODUCT_LIMITS.imageTypes as readonly string[]).includes(file.type)) {
      return "Faqat PNG, JPG yoki WEBP rasm yuklash mumkin";
    }
    if (file.size > PRODUCT_LIMITS.imageMaxBytes) {
      return "Rasm hajmi 5 MB dan oshmasligi kerak";
    }
  }
  return null;
}

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/session", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setSession(await res.json());
      setSessionError(false);
    } catch {
      setSessionError(true);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  return (
    <main className="min-h-screen">
      <nav className="border-b border-neutral-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="text-xl font-bold tracking-widest uppercase">
            Admin
          </span>
          <a href="/" className="text-sm text-neutral-500 hover:text-neutral-900">
            Do&apos;konga qaytish →
          </a>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {sessionError ? (
          <p className="text-red-600">Server bilan bog&apos;lanib bo&apos;lmadi. Sahifani yangilang.</p>
        ) : !session ? (
          <p className="text-neutral-500">Yuklanmoqda…</p>
        ) : !session.configured ? (
          <NotConfigured />
        ) : !session.authenticated ? (
          <LoginForm onSuccess={loadSession} />
        ) : (
          <AdminHome autoPrompt={session.autoPrompt} onLogout={loadSession} />
        )}
      </div>
    </main>
  );
}

const TABS = [
  { id: "orders", label: "Buyurtmalar" },
  { id: "products", label: "Mahsulotlar" },
  { id: "delivery", label: "Yetkazib berish" },
  { id: "telegram", label: "Telegram" },
  { id: "keys", label: "API kalitlar" },
  { id: "password", label: "Parol" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function AdminHome({
  autoPrompt,
  onLogout,
}: {
  autoPrompt: boolean;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<TabId>("orders");
  const settings = useAdminSettings(onLogout);
  const orders = useAdminOrders(onLogout);

  async function logout() {
    await fetch("/api/admin/login", { method: "DELETE" }).catch(() => undefined);
    onLogout();
  }

  // Saving an OpenAI key turns the "write prompt from image" button on or off.
  const hasOpenAI = settings.data ? Boolean(settings.data.keys.openai.source) : autoPrompt;

  return (
    <>
      <div className="flex items-center justify-between gap-4 mb-8 border-b border-neutral-200">
        <div className="flex gap-1 overflow-x-auto -mb-px" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? "border-neutral-900 text-neutral-900 font-medium"
                  : "border-transparent text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {t.label}
              {t.id === "orders" && orders.newCount > 0 && (
                <span className="ml-1.5 inline-grid place-items-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-medium">
                  {orders.newCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <button onClick={logout} className="text-sm text-neutral-500 hover:text-neutral-900 shrink-0 pb-2">
          Chiqish
        </button>
      </div>

      {tab === "orders" ? (
        <OrdersPanel
          orders={orders.orders}
          error={orders.error}
          onUnauthorized={onLogout}
          onChanged={(updated) =>
            orders.setOrders((list) => list?.map((o) => (o.id === updated.id ? updated : o)) ?? null)
          }
        />
      ) : tab === "products" ? (
        <Dashboard autoPrompt={hasOpenAI} onLogout={onLogout} />
      ) : tab === "telegram" ? (
        <TelegramPanel onUnauthorized={onLogout} />
      ) : tab === "password" ? (
        <PasswordPanel onUnauthorized={onLogout} />
      ) : settings.error ? (
        <p className="text-sm text-red-600">{settings.error}</p>
      ) : !settings.data ? (
        <p className="text-sm text-neutral-500">Yuklanmoqda…</p>
      ) : tab === "delivery" ? (
        <DeliveryPanel initial={settings.data.delivery} onSaved={settings.setData} onUnauthorized={onLogout} />
      ) : (
        <KeysPanel keys={settings.data.keys} onSaved={settings.setData} onUnauthorized={onLogout} />
      )}
    </>
  );
}

function NotConfigured() {
  return (
    <div className="max-w-lg bg-white border border-neutral-200 rounded-lg p-6">
      <h1 className="text-lg font-semibold">Admin paneli yoqilmagan</h1>
      <p className="text-sm text-neutral-600 mt-2">
        <code>.env.local</code> fayliga quyidagi qatorni qo&apos;shing va serverni
        qayta ishga tushiring:
      </p>
      <pre className="mt-3 bg-neutral-100 rounded p-3 text-sm">ADMIN_PASSWORD=kuchli-parol</pre>
    </div>
  );
}

function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!password) {
      setError("Parolni kiriting");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      onSuccess();
    } catch {
      setError("Server bilan bog'lanib bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="max-w-sm mx-auto bg-white border border-neutral-200 rounded-lg p-6 mt-10"
    >
      <h1 className="text-lg font-semibold">Admin sifatida kirish</h1>
      <label className="block text-sm text-neutral-600 mt-4" htmlFor="password">
        Parol
      </label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mt-1 w-full border border-neutral-300 rounded-md px-3 py-2"
      />
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full py-2.5 bg-neutral-900 text-white rounded-md text-sm font-medium disabled:opacity-50"
      >
        {busy ? "Tekshirilmoqda…" : "Kirish"}
      </button>
    </form>
  );
}

function Dashboard({
  autoPrompt,
  onLogout,
}: {
  autoPrompt: boolean;
  onLogout: () => void;
}) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (!res.ok) throw new Error(await readError(res));
      const data: { products: Product[] } = await res.json();
      setProducts(data.products);
      setListError(null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Ro'yxatni yuklab bo'lmadi");
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function remove(product: Product) {
    setDeletingId(product.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      if (!res.ok) {
        setNotice(await readError(res));
        return;
      }
      if (editing?.id === product.id) setEditing(null);
      setNotice(`"${product.name}" o'chirildi`);
      await loadProducts();
    } catch {
      setNotice("Server bilan bog'lanib bo'lmadi");
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_1fr] items-start">
      <ProductForm
        key={editing?.id ?? "new"}
        product={editing}
        autoPrompt={autoPrompt}
        onCancel={() => setEditing(null)}
        onUnauthorized={onLogout}
        onSaved={async (saved, isNew) => {
          setEditing(null);
          setNotice(isNew ? `"${saved.name}" qo'shildi` : `"${saved.name}" saqlandi`);
          await loadProducts();
        }}
      />

      <section>
        <h2 className="text-lg font-semibold">
          Mahsulotlar {products ? `(${products.length})` : ""}
        </h2>

        {notice && (
          <p className="mt-3 text-sm bg-neutral-100 rounded-md px-3 py-2">{notice}</p>
        )}
        {listError && <p className="mt-3 text-sm text-red-600">{listError}</p>}
        {!products && !listError && (
          <p className="mt-3 text-sm text-neutral-500">Yuklanmoqda…</p>
        )}

        <ul className="mt-4 divide-y divide-neutral-200 bg-white border border-neutral-200 rounded-lg">
          {products?.map((p) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.image}
                alt={p.name}
                className="w-14 h-16 object-cover rounded bg-neutral-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{p.name}</p>
                <p className="text-sm text-neutral-500">${p.price}</p>
              </div>
              {confirmDeleteId === p.id ? (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => remove(p)}
                    disabled={deletingId === p.id}
                    className="text-sm px-3 py-1.5 rounded-md bg-red-600 text-white disabled:opacity-50"
                  >
                    {deletingId === p.id ? "…" : "Ha, o'chir"}
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-sm px-3 py-1.5 rounded-md border border-neutral-300"
                  >
                    Yo&apos;q
                  </button>
                </div>
              ) : (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setEditing(p);
                      setNotice(null);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-sm px-3 py-1.5 rounded-md border border-neutral-300 hover:bg-neutral-50"
                  >
                    Tahrirlash
                  </button>
                  <button
                    onClick={() => setConfirmDeleteId(p.id)}
                    className="text-sm px-3 py-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                  >
                    O&apos;chirish
                  </button>
                </div>
              )}
            </li>
          ))}
          {products?.length === 0 && (
            <li className="p-4 text-sm text-neutral-500">Hali mahsulot yo&apos;q</li>
          )}
        </ul>
      </section>
    </div>
  );
}

function ProductForm({
  product,
  autoPrompt,
  onCancel,
  onSaved,
  onUnauthorized,
}: {
  product: Product | null;
  autoPrompt: boolean;
  onCancel: () => void;
  onSaved: (product: Product, isNew: boolean) => void | Promise<void>;
  onUnauthorized: () => void;
}) {
  const isNew = product === null;
  const [form, setForm] = useState<FormState>(
    product
      ? { name: product.name, price: String(product.price), prompt: product.prompt }
      : EMPTY_FORM
  );
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(product?.image ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Release the temporary preview URL when it changes or the form closes.
  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function pickFile(f: File | null) {
    setError(null);
    if (!f) return;
    if (!(PRODUCT_LIMITS.imageTypes as readonly string[]).includes(f.type)) {
      setError("Faqat PNG, JPG yoki WEBP rasm yuklash mumkin");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (f.size > PRODUCT_LIMITS.imageMaxBytes) {
      setError("Rasm hajmi 5 MB dan oshmasligi kerak");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function generatePrompt() {
    setError(null);
    let image: Blob | null = file;
    if (!image && product) {
      try {
        const res = await fetch(product.image);
        if (res.ok) image = await res.blob();
      } catch {
        // handled below
      }
    }
    if (!image) {
      setError("Avval rasmni tanlang");
      return;
    }
    setGenerating(true);
    try {
      const body = new FormData();
      body.append("image", image);
      const res = await fetch("/api/enhance-prompt", { method: "POST", body });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      const data: { prompt?: string } = await res.json();
      if (data.prompt) update("prompt", data.prompt.slice(0, PRODUCT_LIMITS.promptMax));
      else setError("Prompt yozilmadi, qo'lda yozing");
    } catch {
      setError("Server bilan bog'lanib bo'lmadi");
    } finally {
      setGenerating(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validate(form, file, isNew);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("name", form.name.trim());
      body.append("price", form.price.trim());
      body.append("prompt", form.prompt.trim());
      if (file) body.append("image", file);

      const res = await fetch(
        isNew
          ? "/api/admin/products"
          : `/api/admin/products/${encodeURIComponent(product.id)}`,
        { method: isNew ? "POST" : "PUT", body }
      );
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      const data: { product: Product } = await res.json();
      if (isNew) {
        setForm(EMPTY_FORM);
        setFile(null);
        setPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      await onSaved(data.product, isNew);
    } catch {
      setError("Server bilan bog'lanib bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="bg-white border border-neutral-200 rounded-lg p-5 lg:sticky lg:top-6"
    >
      <h2 className="text-lg font-semibold">
        {isNew ? "Yangi mahsulot" : "Mahsulotni tahrirlash"}
      </h2>

      <label className="block text-sm text-neutral-600 mt-4">
        Rasm {isNew ? "" : "(o'zgartirmasangiz, eskisi qoladi)"}
      </label>
      <div className="mt-1 flex items-center gap-3">
        <div className="w-20 h-24 rounded bg-neutral-100 overflow-hidden shrink-0">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="w-full h-full object-cover" />
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          className="text-sm min-w-0 file:mr-2 file:px-3 file:py-1.5 file:rounded-md file:border file:border-neutral-300 file:bg-white file:text-sm"
        />
      </div>
      <p className="text-xs text-neutral-400 mt-1">
        PNG, JPG yoki WEBP, 5 MB gacha. Oq fonda, kiyim to&apos;liq ko&apos;rinib tursin.
      </p>

      <label className="block text-sm text-neutral-600 mt-4" htmlFor="name">
        Nomi
      </label>
      <input
        id="name"
        value={form.name}
        maxLength={PRODUCT_LIMITS.nameMax}
        onChange={(e) => update("name", e.target.value)}
        className="mt-1 w-full border border-neutral-300 rounded-md px-3 py-2"
        placeholder="Masalan: Ko'k futbolka"
      />

      <label className="block text-sm text-neutral-600 mt-4" htmlFor="price">
        Narxi ($)
      </label>
      <input
        id="price"
        inputMode="decimal"
        value={form.price}
        onChange={(e) => update("price", e.target.value)}
        className="mt-1 w-full border border-neutral-300 rounded-md px-3 py-2"
        placeholder="49.90"
      />

      <div className="flex items-end justify-between mt-4 gap-2">
        <label className="block text-sm text-neutral-600" htmlFor="prompt">
          Prompt (inglizcha)
        </label>
        {autoPrompt && (
          <button
            type="button"
            onClick={generatePrompt}
            disabled={generating || busy}
            className="text-xs px-2 py-1 rounded border border-neutral-300 hover:bg-neutral-50 disabled:opacity-50"
          >
            {generating ? "Yozilmoqda…" : "Rasmdan avtomatik yozish"}
          </button>
        )}
      </div>
      <textarea
        id="prompt"
        rows={4}
        value={form.prompt}
        maxLength={PRODUCT_LIMITS.promptMax}
        onChange={(e) => update("prompt", e.target.value)}
        className="mt-1 w-full border border-neutral-300 rounded-md px-3 py-2 text-sm"
        placeholder="Substitute the current top with a blue cotton t-shirt with a round neck"
      />
      <p className="text-xs text-neutral-400 mt-1">
        Ustki kiyim: &quot;Substitute the current top with …&quot;. Bosh kiyim:
        &quot;Substitute the current headwear with …&quot;. Shim: &quot;Substitute the current
        bottoms with …&quot;. Oyoq kiyim: &quot;Substitute the current shoes with …&quot;. Rang,
        mato va fasonni yozing. Shim va oyoq kiyimda mijoz kamerada to&apos;liq bo&apos;yi bilan
        ko&apos;rinishi so&apos;raladi.
      </p>

      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

      <div className="flex gap-2 mt-5">
        <button
          type="submit"
          disabled={busy || generating}
          className="flex-1 py-2.5 bg-neutral-900 text-white rounded-md text-sm font-medium disabled:opacity-50"
        >
          {busy ? "Saqlanmoqda…" : isNew ? "Qo'shish" : "Saqlash"}
        </button>
        {!isNew && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2.5 border border-neutral-300 rounded-md text-sm"
          >
            Bekor qilish
          </button>
        )}
      </div>
    </form>
  );
}
