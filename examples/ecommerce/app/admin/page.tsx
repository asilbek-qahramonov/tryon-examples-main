"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_LIMITS, Product } from "@/lib/products";
import { ORDER_STATUSES, Order, formatMoney } from "@/lib/orders";
import { DeliveryPanel, KeysPanel, PasswordPanel, useAdminSettings } from "@/components/AdminSettings";
import { formatDuration } from "@/lib/settings";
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

  if (session?.configured && session.authenticated) {
    return (
      <main className="adm">
        <AdminHome autoPrompt={session.autoPrompt} onLogout={loadSession} />
      </main>
    );
  }

  return (
    <main className="adm">
      <div className="adm-login">
        {sessionError ? (
          <div className="adm-card text-center">
            <p className="adm-brand">SnapFit</p>
            <p className="adm-note err mt-6">Server bilan bog&apos;lanib bo&apos;lmadi. Sahifani yangilang.</p>
          </div>
        ) : !session ? (
          <p className="muted text-[14px]">Yuklanmoqda…</p>
        ) : !session.configured ? (
          <NotConfigured />
        ) : (
          <LoginForm onSuccess={loadSession} />
        )}
      </div>
    </main>
  );
}

// ---------- shell ----------


// On desktop the content column scrolls (the window doesn't); on phones the window does.
function scrollAdminTop(behavior: ScrollBehavior = "auto") {
  document.querySelector(".adm-col")?.scrollTo({ top: 0, behavior });
  window.scrollTo({ top: 0, behavior });
}

const TABS = [
  { id: "overview", label: "Bosh sahifa", title: "Xush kelibsiz", sub: "Do'koningizning bugungi holati bir qarashda.", icon: <IconHome /> },
  { id: "orders", label: "Buyurtmalar", title: "Buyurtmalar", sub: "Yangi buyurtmalar har 15 soniyada o'zi yangilanadi.", icon: <IconBox /> },
  { id: "products", label: "Mahsulotlar", title: "Mahsulotlar", sub: "Katalogga kiyim qo'shing, tahrirlang yoki o'chiring.", icon: <IconTag /> },
  { id: "delivery", label: "Yetkazib berish", title: "Yetkazib berish", sub: "Narx, bepul chegara, muddat va hudud.", icon: <IconTruck /> },
  { id: "telegram", label: "Telegram", title: "Telegram xabarlari", sub: "Har bir yangi buyurtma botga keladi.", icon: <IconSend /> },
  { id: "keys", label: "API kalitlar", title: "API kalitlar", sub: "Jonli va rasmli kiyib ko'rish xizmatlari.", icon: <IconKey /> },
  { id: "password", label: "Xavfsizlik", title: "Xavfsizlik", sub: "Admin parolini o'zgartirish.", icon: <IconLock /> },
] as const;
type TabId = (typeof TABS)[number]["id"];

function AdminHome({ autoPrompt, onLogout }: { autoPrompt: boolean; onLogout: () => void }) {
  const [tab, setTab] = useState<TabId>("overview");
  const settings = useAdminSettings(onLogout);
  const orders = useAdminOrders(onLogout);
  const current = TABS.find((t) => t.id === tab)!;

  async function logout() {
    await fetch("/api/admin/login", { method: "DELETE" }).catch(() => undefined);
    onLogout();
  }

  function go(id: TabId) {
    setTab(id);
    scrollAdminTop();
  }

  // Saving an OpenAI key turns the "write prompt from image" button on or off.
  const hasOpenAI = settings.data ? Boolean(settings.data.keys.openai.source) : autoPrompt;
  const credits = settings.data?.photoroomCredits ?? null;
  const liveCredits = settings.data?.decartCredits ?? null;

  const navButton = (t: (typeof TABS)[number]) => (
    <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => go(t.id)} aria-current={tab === t.id ? "page" : undefined}>
      {t.icon}
      {t.label}
      {t.id === "orders" && orders.newCount > 0 && <span className="pill tnum">{orders.newCount}</span>}
    </button>
  );

  return (
    <div className="adm-shell">
      {/* desktop sidebar */}
      <aside className="adm-side">
        <div className="adm-brand">
          SnapFit
          <small>Boshqaruv paneli</small>
        </div>
        <nav className="adm-nav" aria-label="Bo'limlar">{TABS.map(navButton)}</nav>
        <div className="adm-side-foot">
          {(liveCredits || credits) && (
            <button type="button" className="adm-side-card text-left" onClick={() => go("keys")} title="API kalitlar">
              <div className="t">Qolgan kredit</div>
              {liveCredits && (
                <div className="r">
                  <span>Jonli video</span>
                  <b className="tnum">{formatDuration(liveCredits.seconds)}</b>
                </div>
              )}
              {credits && (
                <div className="r">
                  <span>Rasm</span>
                  <b className="tnum">{credits.available} ta</b>
                </div>
              )}
            </button>
          )}
          <a href="/" className="adm-side-link" target="_blank" rel="noreferrer">
            <IconStore /> Do&apos;konni ochish
          </a>
          <button type="button" onClick={logout} className="adm-side-link w-full text-left">
            <IconLogout /> Chiqish
          </button>
        </div>
      </aside>

      <div className="adm-col min-w-0">
        {/* phone top bar */}
        <header className="adm-top">
          <div className="adm-top-row">
            <div className="adm-brand">SnapFit<small>admin</small></div>
            <div className="flex items-center gap-1">
              <a href="/" className="adm-side-link" aria-label="Do'konni ochish"><IconStore /></a>
              <button type="button" onClick={logout} className="adm-side-link" aria-label="Chiqish"><IconLogout /></button>
            </div>
          </div>
          <nav className="adm-top-nav" aria-label="Bo'limlar">
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => go(t.id)}>
                {t.label}
                {t.id === "orders" && orders.newCount > 0 && <span className="pill tnum">{orders.newCount}</span>}
              </button>
            ))}
          </nav>
        </header>

        <section className="adm-main">
          <div className="adm-head">
            <div>
              <h1>{current.title}</h1>
              <p>{current.sub}</p>
            </div>
            {tab === "orders" && (
              <button type="button" className="adm-btn ghost sm" onClick={orders.reload}>
                <IconRefresh /> Yangilash
              </button>
            )}
          </div>

          <div key={tab} className="adm-fade">
            {tab === "overview" ? (
              <Overview orders={orders.orders} settingsData={settings.data} onGo={go} />
            ) : tab === "orders" ? (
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
              <p className="adm-note err">{settings.error}</p>
            ) : !settings.data ? (
              <p className="muted text-[14px]">Yuklanmoqda…</p>
            ) : tab === "delivery" ? (
              <DeliveryPanel initial={settings.data.delivery} onSaved={settings.setData} onUnauthorized={onLogout} />
            ) : (
              <KeysPanel
                keys={settings.data.keys}
                photoroomCredits={settings.data.photoroomCredits}
                decartCredits={settings.data.decartCredits}
                onSaved={settings.setData}
                onUnauthorized={onLogout}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------- overview ----------

type SettingsData = ReturnType<typeof useAdminSettings>["data"];

function Overview({ orders, settingsData, onGo }: { orders: Order[] | null; settingsData: SettingsData; onGo: (id: TabId) => void }) {
  const [productCount, setProductCount] = useState<number | null>(null);
  const [telegram, setTelegram] = useState<{ ready: boolean; bot: string | null } | null>(null);
  useEffect(() => {
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { products?: Product[] } | null) => setProductCount(d?.products?.length ?? null))
      .catch(() => undefined);
    fetch("/api/admin/telegram", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { token?: { source: string | null }; chatId?: string | null; bot?: string | null } | null) => {
        if (d) setTelegram({ ready: Boolean(d.token?.source && d.chatId), bot: d.bot ?? null });
      })
      .catch(() => undefined);
  }, []);

  const stats = useMemo(() => {
    const list = orders ?? [];
    const today = new Date().toDateString();
    const active = list.filter((o) => o.status !== "cancelled");
    return {
      fresh: list.filter((o) => o.status === "new").length,
      today: list.filter((o) => new Date(o.createdAt).toDateString() === today).length,
      revenue: active.reduce((n, o) => n + o.total, 0),
      delivered: list.filter((o) => o.status === "delivered").length,
      total: list.length,
    };
  }, [orders]);

  const keys = settingsData?.keys;
  const services: { name: string; on: boolean; note: string; tab: TabId }[] = [
    {
      name: "Jonli kiyib ko'rish (SnapFit)",
      on: Boolean(keys?.decart.source),
      note: settingsData?.decartCredits
        ? `≈ ${formatDuration(settingsData.decartCredits.seconds)} qoldi (${settingsData.decartCredits.credits} kredit)`
        : keys?.decart.source ? "Ulangan" : "Kalit yo'q",
      tab: "keys",
    },
    {
      name: "Rasmda kiyib ko'rish (Photoroom)",
      on: Boolean(keys?.photoroom.source),
      note: settingsData?.photoroomCredits ? `${settingsData.photoroomCredits.available} kredit qoldi` : keys?.photoroom.source ? "Ulangan" : "Kalit yo'q",
      tab: "keys",
    },
    {
      name: "Telegram xabarlari",
      on: Boolean(telegram?.ready),
      note: telegram?.ready ? `Buyurtmalar ${telegram.bot ? "@" + telegram.bot : "botga"} keladi` : "Bot yoki chat tanlanmagan",
      tab: "telegram",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="adm-stats">
        <button type="button" className="adm-stat dark text-left" onClick={() => onGo("orders")}>
          <span className="k"><IconBox /> Yangi buyurtmalar</span>
          <div className="v tnum">{orders ? stats.fresh : "—"}</div>
          <div className="s">{stats.fresh > 0 ? "Javob kutmoqda →" : "Hammasi ko'rib chiqilgan"}</div>
        </button>
        <div className="adm-stat">
          <span className="k"><IconCalendar /> Bugun</span>
          <div className="v tnum">{orders ? stats.today : "—"}</div>
          <div className="s">ta buyurtma</div>
        </div>
        <div className="adm-stat">
          <span className="k"><IconCoins /> Tushum</span>
          <div className="v tnum">{orders ? formatMoney(stats.revenue) : "—"}</div>
          <div className="s">bekor qilinganlarsiz, {stats.total} ta buyurtma</div>
        </div>
        <button type="button" className="adm-stat text-left" onClick={() => onGo("products")}>
          <span className="k"><IconTag /> Mahsulotlar</span>
          <div className="v tnum">{productCount ?? "—"}</div>
          <div className="s">katalogda</div>
        </button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start">
        <div className="adm-card">
          <div className="flex items-center justify-between gap-3">
            <h2>Oxirgi buyurtmalar</h2>
            <button type="button" className="adm-btn ghost sm" onClick={() => onGo("orders")}>Hammasi</button>
          </div>
          {!orders ? (
            <p className="muted text-[14px] mt-4">Yuklanmoqda…</p>
          ) : orders.length === 0 ? (
            <p className="muted text-[14px] mt-4">Hali buyurtma yo&apos;q. Do&apos;konda buyurtma berilsa, shu yerda ko&apos;rinadi.</p>
          ) : (
            <div className="adm-rows mt-2">
              {orders.slice(0, 6).map((o) => (
                <div key={o.id} className="adm-row">
                  <div className="adm-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {o.items[0] && <img src={o.items[0].image} alt="" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium truncate">
                      #{o.number} · {o.customer.name}
                    </p>
                    <p className="text-[13px] muted truncate">
                      {o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[14.5px] font-medium tnum">{formatMoney(o.total)}</p>
                    <span className={`adm-badge ${o.status} mt-1`}>{ORDER_STATUSES.find((s) => s.id === o.status)?.label}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="adm-card">
          <h2>Xizmatlar holati</h2>
          <div className="adm-rows mt-2">
            {services.map((s) => (
              <button key={s.name} type="button" className="adm-row text-left" onClick={() => onGo(s.tab)}>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium">{s.name}</p>
                  <p className="text-[12.5px] muted">{s.note}</p>
                </div>
                <span className={`adm-badge ${s.on ? "on" : "off"}`}>{s.on ? "Yoqilgan" : "O'chiq"}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- sign-in ----------

function NotConfigured() {
  return (
    <div className="adm-card">
      <p className="adm-brand">SnapFit</p>
      <h1 className="text-[18px] font-medium mt-6">Admin paneli yoqilmagan</h1>
      <p className="text-[14px] muted mt-2">
        <code>.env.local</code> fayliga quyidagi qatorni qo&apos;shing va serverni qayta ishga tushiring:
      </p>
      <pre className="mt-3 rounded-[10px] bg-[color:var(--sand)] p-3 text-[13px]">ADMIN_PASSWORD=kuchli-parol</pre>
    </div>
  );
}

function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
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
    <form onSubmit={submit} className="adm-card adm-fade">
      <p className="adm-brand">SnapFit</p>
      <p className="text-center text-[12px] tracking-[0.2em] uppercase muted mt-2">Boshqaruv paneli</p>
      <h1 className="display text-[28px] text-center mt-8">Xush kelibsiz</h1>
      <p className="text-center text-[14px] muted mt-1">Davom etish uchun admin parolini kiriting</p>

      <label className="adm-label" htmlFor="password">Parol</label>
      <div className="relative">
        <input
          id="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="adm-input pr-20"
        />
        <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 mt-[3px] text-[12.5px] muted hover:text-[color:var(--ink)]">
          {show ? "Yashirish" : "Ko'rsatish"}
        </button>
      </div>
      {error && <p className="adm-note err">{error}</p>}
      <button type="submit" disabled={busy} className="adm-btn block mt-5">
        {busy ? "Tekshirilmoqda…" : "Kirish"}
      </button>
      <a href="/" className="block text-center text-[13px] muted mt-5 hover:text-[color:var(--ink)]">← Do&apos;konga qaytish</a>
    </form>
  );
}

// ---------- products ----------

function Dashboard({ autoPrompt, onLogout }: { autoPrompt: boolean; onLogout: () => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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

  const q = query.trim().toLowerCase();
  const shown = products?.filter((p) => !q || p.name.toLowerCase().includes(q)) ?? null;

  return (
    <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)] items-start">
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

      <section className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-[17px] font-medium">
            Katalog <span className="muted tnum">{products ? products.length : ""}</span>
          </h2>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Qidirish…"
            aria-label="Mahsulot qidirish"
            className="adm-input !mt-0 max-w-[240px] !py-2"
          />
        </div>

        {notice && <p className="adm-note ok !mt-0 mb-4">{notice}</p>}
        {listError && <p className="adm-note err !mt-0 mb-4">{listError}</p>}
        {!products && !listError && <p className="muted text-[14px]">Yuklanmoqda…</p>}
        {shown?.length === 0 && <p className="muted text-[14px]">{products?.length ? "Hech narsa topilmadi" : "Hali mahsulot yo'q"}</p>}

        <div className="adm-pgrid">
          {shown?.map((p) => (
            <article key={p.id} className={`adm-pcard ${editing?.id === p.id ? "editing" : ""}`}>
              <div className="img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt={p.name} />
              </div>
              <div className="body">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[14px] font-medium leading-snug break-words min-w-0">{p.name}</p>
                  <p className="text-[14px] tnum shrink-0">${p.price}</p>
                </div>
                {confirmDeleteId === p.id ? (
                  <div className="mt-auto flex gap-2">
                    <button onClick={() => remove(p)} disabled={deletingId === p.id} className="adm-btn danger sm flex-1">
                      {deletingId === p.id ? "…" : "Ha, o'chir"}
                    </button>
                    <button onClick={() => setConfirmDeleteId(null)} className="adm-btn ghost sm">Yo&apos;q</button>
                  </div>
                ) : (
                  <div className="mt-auto flex gap-2">
                    <button
                      onClick={() => {
                        setEditing(p);
                        setNotice(null);
                        scrollAdminTop("smooth");
                      }}
                      className="adm-btn ghost sm flex-1"
                    >
                      Tahrirlash
                    </button>
                    <button onClick={() => setConfirmDeleteId(p.id)} className="adm-btn soft-danger sm" aria-label={`O'chirish: ${p.name}`}>
                      <IconTrash />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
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
    <form onSubmit={submit} className="adm-card xl:sticky xl:top-8">
      <div className="flex items-center justify-between gap-3">
        <h2>{isNew ? "Yangi mahsulot" : "Tahrirlash"}</h2>
        {!isNew && <span className="adm-badge confirmed">{product.name}</span>}
      </div>

      <span className="adm-label">Rasm</span>
      <label className="adm-drop">
        <span className="pv">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" />
          ) : (
            <IconImage />
          )}
        </span>
        <span className="min-w-0">
          <b className="block text-[14px] font-medium">{preview ? "Rasmni almashtirish" : "Rasm tanlash"}</b>
          <span className="block text-[12px] muted mt-0.5">
            PNG, JPG yoki WEBP, 5 MB gacha. Oq fonda, kiyim to&apos;liq ko&apos;rinsin.
          </span>
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          className="sr-only"
        />
      </label>

      <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
        <label className="adm-label">
          Nomi
          <input
            value={form.name}
            maxLength={PRODUCT_LIMITS.nameMax}
            onChange={(e) => update("name", e.target.value)}
            className="adm-input"
            placeholder="Ko'k futbolka"
          />
        </label>
        <label className="adm-label">
          Narxi ($)
          <input
            inputMode="decimal"
            value={form.price}
            onChange={(e) => update("price", e.target.value)}
            className="adm-input tnum"
            placeholder="49.90"
          />
        </label>
      </div>

      <div className="flex items-end justify-between gap-2">
        <span className="adm-label">Prompt (inglizcha)</span>
        {autoPrompt && (
          <button type="button" onClick={generatePrompt} disabled={generating || busy} className="adm-btn ghost sm">
            {generating ? "Yozilmoqda…" : "✨ Rasmdan yozish"}
          </button>
        )}
      </div>
      <textarea
        rows={4}
        value={form.prompt}
        maxLength={PRODUCT_LIMITS.promptMax}
        onChange={(e) => update("prompt", e.target.value)}
        className="adm-input text-[13.5px] resize-y"
        placeholder="Substitute the current top with a blue cotton t-shirt with a round neck"
      />
      <details className="mt-2 text-[12px] muted leading-[1.55]">
        <summary className="cursor-pointer select-none">Prompt qanday yoziladi?</summary>
        <p className="mt-2">
          Ustki kiyim: &quot;Substitute the current top with …&quot;. Bosh kiyim: &quot;Substitute the current
          headwear with …&quot;. Shim: &quot;Substitute the current bottoms with …&quot;. Oyoq kiyim:
          &quot;Substitute the current shoes with …&quot;. Rang, mato va fasonni yozing. Shim va oyoq kiyimda
          mijoz kamerada to&apos;liq bo&apos;yi bilan ko&apos;rinishi so&apos;raladi.
        </p>
      </details>

      {error && <p className="adm-note err">{error}</p>}

      <div className="flex gap-2 mt-5">
        <button type="submit" disabled={busy || generating} className="adm-btn flex-1">
          {busy ? "Saqlanmoqda…" : isNew ? "Katalogga qo'shish" : "Saqlash"}
        </button>
        {!isNew && (
          <button type="button" onClick={onCancel} disabled={busy} className="adm-btn ghost">
            Bekor qilish
          </button>
        )}
      </div>
    </form>
  );
}

// ---------- icons ----------

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
function IconHome() { return <Svg><path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" /></Svg>; }
function IconBox() { return <Svg><path d="M4 7.5L12 3.5l8 4v9l-8 4-8-4z" /><path d="M4 7.5l8 4 8-4M12 11.5v9" /></Svg>; }
function IconTag() { return <Svg><path d="M3.5 12.3V4.5a1 1 0 0 1 1-1h7.8l8.2 8.2a1 1 0 0 1 0 1.4l-7.8 7.8a1 1 0 0 1-1.4 0z" /><circle cx="8" cy="8" r="1.4" /></Svg>; }
function IconTruck() { return <Svg><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></Svg>; }
function IconSend() { return <Svg><path d="M21 3.5L10.5 14M21 3.5l-6.5 17-4-6.5-6.5-4z" /></Svg>; }
function IconKey() { return <Svg><circle cx="8" cy="15" r="4" /><path d="M11 12l8.5-8.5M16.5 6.5l2.5 2.5M14.5 8.5l2 2" /></Svg>; }
function IconLock() { return <Svg><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></Svg>; }
function IconStore() { return <Svg><path d="M4 9.5L5.5 4h13L20 9.5M4 9.5h16M4 9.5v10.5h16V9.5M9.5 20v-5h5v5" /></Svg>; }
function IconLogout() { return <Svg><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h11" /></Svg>; }
function IconRefresh() { return <Svg><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4" /></Svg>; }
function IconCalendar() { return <Svg><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Svg>; }
function IconCoins() { return <Svg><ellipse cx="12" cy="7" rx="7" ry="3" /><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" /></Svg>; }
function IconTrash() { return <Svg><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></Svg>; }
function IconImage() { return <Svg><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="M20.5 15.5l-5-5L6 19.5" /></Svg>; }
