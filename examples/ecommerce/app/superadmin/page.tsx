"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { KeysPanel, useAdminSettings } from "@/components/AdminSettings";
import { TelegramPanel } from "@/components/AdminTelegram";
import { IkawnUsagePanel } from "@/components/AdminIkawnUsage";

// SnapFit owner console: applications from the landing page, store logins,
// subscription plans, and every key / bot token the service runs on.

interface Plan {
  id: string;
  name: string;
  price: number;
  sessions: number;
  features: string[];
  highlight: boolean;
  active: boolean;
}
type AppStatus = "new" | "contacted" | "approved" | "rejected";
interface Application {
  id: string;
  name: string;
  storeName: string;
  phone: string;
  city: string;
  planId: string;
  comment: string;
  status: AppStatus;
  accountId?: string;
  createdAt: string;
}
interface Account {
  id: string;
  login: string;
  storeName: string;
  ownerName: string;
  phone: string;
  planId: string;
  status: "active" | "blocked";
  paidUntil: string;
  applicationId?: string;
  createdAt: string;
}

const STATUS_LABEL: Record<AppStatus, string> = {
  new: "Yangi",
  contacted: "Bog'lanildi",
  approved: "Hisob ochildi",
  rejected: "Rad etildi",
};
const STATUS_BADGE: Record<AppStatus, string> = { new: "new", contacted: "confirmed", approved: "on", rejected: "cancelled" };

const som = (n: number) => `${n.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
const day = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
};

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") return data.error;
  } catch {
    // not JSON
  }
  return `Xatolik (${res.status})`;
}

// Small JSON helper; a 401 sends the console back to the login screen.
async function api<T>(url: string, onLogout: () => void, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (res.status === 401) {
    onLogout();
    throw new Error("Sessiya tugadi");
  }
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<T>;
}

export default function SuperadminPage() {
  const [session, setSession] = useState<{ configured: boolean; authenticated: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/superadmin/session", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setSession(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (session?.authenticated) {
    return (
      <main className="adm">
        <Console onLogout={load} />
      </main>
    );
  }

  return (
    <main className="adm">
      <div className="adm-login">
        {failed ? (
          <div className="adm-card text-center">
            <p className="adm-brand">SnapFit</p>
            <p className="adm-note err mt-6">Server bilan bog&apos;lanib bo&apos;lmadi. Sahifani yangilang.</p>
          </div>
        ) : !session ? (
          <p className="muted text-[14px]">Yuklanmoqda…</p>
        ) : !session.configured ? (
          <div className="adm-card">
            <p className="adm-brand">SnapFit</p>
            <h1 className="text-[18px] font-medium mt-6">Superadmin yoqilmagan</h1>
            <p className="text-[14px] muted mt-2">
              <code>.env.local</code> fayliga <code>SUPERADMIN_LOGIN</code> va <code>SUPERADMIN_PASSWORD</code> yozing va serverni qayta
              ishga tushiring.
            </p>
          </div>
        ) : (
          <Login onSuccess={load} />
        )}
      </div>
    </main>
  );
}

function Login({ onSuccess }: { onSuccess: () => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!login.trim() || !password) return setError("Login va parolni kiriting");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/superadmin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: login.trim(), password }),
      });
      if (!res.ok) return setError(await readError(res));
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
      <p className="text-center text-[12px] tracking-[0.2em] uppercase muted mt-2">Superadmin</p>
      <h1 className="display text-[28px] text-center mt-8">Xizmat boshqaruvi</h1>
      <label className="adm-label" htmlFor="sa-login">Login</label>
      <input id="sa-login" className="adm-input" autoComplete="username" autoFocus value={login} onChange={(e) => setLogin(e.target.value)} />
      <label className="adm-label" htmlFor="sa-pass">Parol</label>
      <input id="sa-pass" className="adm-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="adm-note err">{error}</p>}
      <button type="submit" disabled={busy} className="adm-btn block mt-5">
        {busy ? "Tekshirilmoqda…" : "Kirish"}
      </button>
    </form>
  );
}

// ---------- console ----------

const TABS = [
  { id: "apps", label: "Arizalar", title: "Arizalar", sub: "Reklama sahifasidan kelgan arizalar. Ariza bo'yicha do'konga hisob oching." },
  { id: "stores", label: "Do'konlar", title: "Do'konlar", sub: "Login va parol berilgan do'konlar, ularning tarifi va to'lov muddati." },
  { id: "plans", label: "Tariflar", title: "Tariflar", sub: "Reklama sahifasida ko'rinadigan obuna tariflari." },
  { id: "ai", label: "SI kalitlari", title: "Jonli kiyinish kalitlari", sub: "iKawn kalitlari. Biri tugasa, keyingisiga o'zi o'tadi." },
  { id: "keys", label: "API kalitlar", title: "API kalitlar", sub: "Rasmda kiyib ko'rish va boshqa xizmatlar kalitlari." },
  { id: "telegram", label: "Telegram", title: "Telegram bot", sub: "Yangi arizalar va buyurtmalar shu botga keladi." },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Console({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<TabId>("apps");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [apps, setApps] = useState<Application[] | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = TABS.find((t) => t.id === tab)!;

  const reload = useCallback(async () => {
    try {
      const [p, a, s] = await Promise.all([
        api<Plan[]>("/api/superadmin/plans", onLogout),
        api<Application[]>("/api/superadmin/applications", onLogout),
        api<Account[]>("/api/superadmin/accounts", onLogout),
      ]);
      setPlans(p);
      setApps(a);
      setAccounts(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yuklab bo'lmadi");
    }
  }, [onLogout]);

  useEffect(() => {
    reload();
    const t = setInterval(reload, 30_000);
    return () => clearInterval(t);
  }, [reload]);

  async function logout() {
    await fetch("/api/superadmin/login", { method: "DELETE" }).catch(() => undefined);
    onLogout();
  }

  const fresh = apps?.filter((a) => a.status === "new").length ?? 0;
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;

  const navBtn = (t: (typeof TABS)[number]) => (
    <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
      {t.label}
      {t.id === "apps" && fresh > 0 && <span className="pill tnum">{fresh}</span>}
    </button>
  );

  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <div className="adm-brand">
          SnapFit
          <small>Superadmin</small>
        </div>
        <nav className="adm-nav" aria-label="Bo'limlar">{TABS.map(navBtn)}</nav>
        <div className="adm-side-foot">
          <div className="adm-side-card">
            <div className="t">Xizmat</div>
            <div className="r"><span>Do&apos;konlar</span><b className="tnum">{accounts?.filter((a) => a.status === "active").length ?? "—"}</b></div>
            <div className="r"><span>Yangi arizalar</span><b className="tnum">{apps ? fresh : "—"}</b></div>
          </div>
          <a href="/" className="adm-side-link" target="_blank" rel="noreferrer">Reklama sahifasi</a>
          <a href="/admin" className="adm-side-link" target="_blank" rel="noreferrer">Do&apos;kon admini</a>
          <button type="button" onClick={logout} className="adm-side-link w-full text-left">Chiqish</button>
        </div>
      </aside>

      <div className="adm-col min-w-0">
        <header className="adm-top">
          <div className="adm-top-row">
            <div className="adm-brand">SnapFit<small>superadmin</small></div>
            <button type="button" onClick={logout} className="adm-side-link">Chiqish</button>
          </div>
          <nav className="adm-top-nav" aria-label="Bo'limlar">{TABS.map(navBtn)}</nav>
        </header>

        <section className="adm-main">
          <div className="adm-head">
            <div>
              <h1>{current.title}</h1>
              <p>{current.sub}</p>
            </div>
          </div>
          {error && <p className="adm-note err !mt-0 mb-4">{error}</p>}
          <div key={tab} className="adm-fade">
            {tab === "apps" ? (
              <Applications apps={apps} plans={plans} planName={planName} onLogout={onLogout} onChanged={reload} />
            ) : tab === "stores" ? (
              <Stores accounts={accounts} plans={plans} planName={planName} onLogout={onLogout} onChanged={reload} />
            ) : tab === "plans" ? (
              <PlansEditor plans={plans} onLogout={onLogout} onSaved={setPlans} />
            ) : tab === "ai" ? (
              <div className="grid gap-5">
                <IkawnUsagePanel onUnauthorized={onLogout} />
                <IkawnKeyAdd onLogout={onLogout} />
              </div>
            ) : tab === "keys" ? (
              <ServiceKeys onLogout={onLogout} />
            ) : (
              <TelegramPanel onUnauthorized={onLogout} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// Shown once after an account is created or its password reset.
function Credentials({ login, password, onClose }: { login: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `SnapFit admin panel\nManzil: ${typeof window !== "undefined" ? window.location.origin : ""}/admin\nLogin: ${login}\nParol: ${password}`;
  return (
    <div className="adm-note ok !mt-0 mb-5">
      <p className="font-medium">Kirish ma&apos;lumotlari tayyor. Parol faqat hozir ko&apos;rinadi, do&apos;konga yuboring.</p>
      <pre className="mt-2 whitespace-pre-wrap text-[13.5px] font-mono">{text}</pre>
      <div className="flex gap-2 mt-3">
        <button
          type="button"
          className="adm-btn sm"
          onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => undefined)}
        >
          {copied ? "Nusxalandi" : "Nusxa olish"}
        </button>
        <button type="button" className="adm-btn ghost sm" onClick={onClose}>Yopish</button>
      </div>
    </div>
  );
}

function suggestLogin(storeName: string): string {
  const map: Record<string, string> = { "ʻ": "", "'": "", "ʼ": "", "`": "", "’": "" };
  const base = storeName
    .toLowerCase()
    .replace(/[ʻ'ʼ`’]/g, (c) => map[c] ?? "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return base.length >= 3 ? base : `dokon-${Math.floor(Math.random() * 9000 + 1000)}`;
}

// ---------- applications ----------

function Applications({
  apps,
  plans,
  planName,
  onLogout,
  onChanged,
}: {
  apps: Application[] | null;
  plans: Plan[];
  planName: (id: string) => string;
  onLogout: () => void;
  onChanged: () => void;
}) {
  const [opening, setOpening] = useState<Application | null>(null);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function setStatus(a: Application, status: AppStatus) {
    try {
      await api("/api/superadmin/applications", onLogout, { method: "PATCH", body: JSON.stringify({ id: a.id, status }) });
      onChanged();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Saqlab bo'lmadi");
    }
  }

  if (!apps) return <p className="muted text-[14px]">Yuklanmoqda…</p>;

  return (
    <div className="grid gap-5">
      {creds && <Credentials {...creds} onClose={() => setCreds(null)} />}
      {notice && <p className="adm-note err !mt-0">{notice}</p>}
      {opening && (
        <AccountForm
          plans={plans}
          from={opening}
          onLogout={onLogout}
          onCancel={() => setOpening(null)}
          onCreated={(login, password) => {
            setOpening(null);
            setCreds({ login, password });
            onChanged();
          }}
        />
      )}
      <div className="adm-card">
        {apps.length === 0 ? (
          <p className="muted text-[14px]">Hali ariza yo&apos;q. Reklama sahifasidagi formadan kelgan arizalar shu yerda ko&apos;rinadi.</p>
        ) : (
          <div className="adm-rows">
            {apps.map((a) => (
              <div key={a.id} className="adm-row flex-wrap">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium">
                    {a.storeName} <span className="muted font-normal">· {a.name}</span>
                  </p>
                  <p className="text-[13px] muted">
                    <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className="underline">{a.phone}</a>
                    {a.city && ` · ${a.city}`} · {planName(a.planId)} · {day(a.createdAt)}
                  </p>
                  {a.comment && <p className="text-[13px] mt-1">{a.comment}</p>}
                </div>
                <span className={`adm-badge ${STATUS_BADGE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                {a.status !== "approved" && (
                  <div className="flex gap-2">
                    <button type="button" className="adm-btn sm" onClick={() => setOpening(a)}>Hisob ochish</button>
                    {a.status === "new" && (
                      <button type="button" className="adm-btn ghost sm" onClick={() => setStatus(a, "contacted")}>Bog&apos;landim</button>
                    )}
                    {a.status !== "rejected" && (
                      <button type="button" className="adm-btn soft-danger sm" onClick={() => setStatus(a, "rejected")}>Rad etish</button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AccountForm({
  plans,
  from,
  onLogout,
  onCancel,
  onCreated,
}: {
  plans: Plan[];
  from?: Application;
  onLogout: () => void;
  onCancel: () => void;
  onCreated: (login: string, password: string) => void;
}) {
  const [f, setF] = useState({
    storeName: from?.storeName ?? "",
    ownerName: from?.name ?? "",
    phone: from?.phone ?? "",
    login: from ? suggestLogin(from.storeName) : "",
    password: "",
    planId: from?.planId ?? plans[0]?.id ?? "",
    months: "1",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const paid = new Date();
      paid.setMonth(paid.getMonth() + Math.max(1, Number(f.months) || 1));
      const out = await api<{ account: Account; password: string }>("/api/superadmin/accounts", onLogout, {
        method: "POST",
        body: JSON.stringify({
          storeName: f.storeName,
          ownerName: f.ownerName,
          phone: f.phone,
          login: f.login.trim().toLowerCase(),
          password: f.password || undefined,
          planId: f.planId,
          paidUntil: paid.toISOString().slice(0, 10),
          applicationId: from?.id,
        }),
      });
      onCreated(out.account.login, out.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlab bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="adm-card max-w-3xl">
      <h2>{from ? `Hisob ochish: ${from.storeName}` : "Yangi do'kon hisobi"}</h2>
      <p className="sub">Parolni bo&apos;sh qoldirsangiz, kuchli parol o&apos;zi yaratiladi.</p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Do'kon nomi"><input className="adm-input" value={f.storeName} onChange={set("storeName")} /></Field>
        <Field label="Egasi"><input className="adm-input" value={f.ownerName} onChange={set("ownerName")} /></Field>
        <Field label="Telefon"><input className="adm-input" value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Login" hint="Kichik lotin harflari, raqam, nuqta yoki chiziqcha">
          <input className="adm-input mono" value={f.login} onChange={set("login")} autoComplete="off" />
        </Field>
        <Field label="Parol (ixtiyoriy)">
          <input className="adm-input mono" value={f.password} onChange={set("password")} autoComplete="new-password" placeholder="o'zi yaratiladi" />
        </Field>
        <Field label="Tarif">
          <select className="adm-input" value={f.planId} onChange={set("planId")}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>{p.name}, {som(p.price)}</option>
            ))}
          </select>
        </Field>
        <Field label="Necha oy to'langan">
          <input className="adm-input tnum" type="number" min={1} max={36} value={f.months} onChange={set("months")} />
        </Field>
      </div>
      {error && <p className="adm-note err">{error}</p>}
      <div className="flex gap-2 mt-5">
        <button type="submit" disabled={busy} className="adm-btn">{busy ? "Yaratilmoqda…" : "Hisob yaratish"}</button>
        <button type="button" className="adm-btn ghost" onClick={onCancel}>Bekor qilish</button>
      </div>
    </form>
  );
}

// ---------- stores ----------

function Stores({
  accounts,
  plans,
  planName,
  onLogout,
  onChanged,
}: {
  accounts: Account[] | null;
  plans: Plan[];
  planName: (id: string) => string;
  onLogout: () => void;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [creds, setCreds] = useState<{ login: string; password: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  async function patch(a: Account, body: Record<string, unknown>) {
    setNotice(null);
    try {
      const out = await api<{ account: Account; password?: string }>("/api/superadmin/accounts", onLogout, {
        method: "PATCH",
        body: JSON.stringify({ id: a.id, ...body }),
      });
      if (out.password) setCreds({ login: out.account.login, password: out.password });
      onChanged();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Saqlab bo'lmadi");
    }
  }

  function extend(a: Account) {
    const base = Math.max(Date.now(), Date.parse(a.paidUntil) || 0);
    const d = new Date(base);
    d.setMonth(d.getMonth() + 1);
    patch(a, { paidUntil: d.toISOString().slice(0, 10) });
  }

  async function remove(a: Account) {
    try {
      await api(`/api/superadmin/accounts?id=${encodeURIComponent(a.id)}`, onLogout, { method: "DELETE" });
      setConfirmDelete(null);
      onChanged();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "O'chirib bo'lmadi");
    }
  }

  if (!accounts) return <p className="muted text-[14px]">Yuklanmoqda…</p>;

  return (
    <div className="grid gap-5">
      {creds && <Credentials {...creds} onClose={() => setCreds(null)} />}
      {notice && <p className="adm-note err !mt-0">{notice}</p>}
      {adding ? (
        <AccountForm
          plans={plans}
          onLogout={onLogout}
          onCancel={() => setAdding(false)}
          onCreated={(login, password) => {
            setAdding(false);
            setCreds({ login, password });
            onChanged();
          }}
        />
      ) : (
        <div>
          <button type="button" className="adm-btn" onClick={() => setAdding(true)}>Yangi do&apos;kon qo&apos;shish</button>
        </div>
      )}
      <div className="adm-card">
        {accounts.length === 0 ? (
          <p className="muted text-[14px]">Hali do&apos;kon yo&apos;q. Arizadan yoki shu yerdan hisob oching.</p>
        ) : (
          <div className="adm-rows">
            {accounts.map((a) => {
              const overdue = Date.parse(a.paidUntil) < Date.now();
              return (
                <div key={a.id} className="adm-row flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium">
                      {a.storeName} <span className="muted font-normal font-mono text-[13px]">· {a.login}</span>
                    </p>
                    <p className="text-[13px] muted">
                      {a.ownerName && `${a.ownerName} · `}
                      {a.phone && `${a.phone} · `}
                      <span className={overdue ? "text-[color:var(--err)]" : ""}>{day(a.paidUntil)} gacha</span>
                    </p>
                  </div>
                  <select
                    className="adm-input !mt-0 !py-1.5 !w-auto text-[13px]"
                    value={a.planId}
                    onChange={(e) => patch(a, { planId: e.target.value })}
                    aria-label="Tarif"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                    {!plans.some((p) => p.id === a.planId) && <option value={a.planId}>{planName(a.planId)}</option>}
                  </select>
                  <span className={`adm-badge ${a.status === "active" ? "on" : "off"}`}>{a.status === "active" ? "Faol" : "Bloklangan"}</span>
                  {confirmDelete === a.id ? (
                    <div className="flex gap-2">
                      <button type="button" className="adm-btn danger sm" onClick={() => remove(a)}>Ha, o&apos;chir</button>
                      <button type="button" className="adm-btn ghost sm" onClick={() => setConfirmDelete(null)}>Yo&apos;q</button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="adm-btn ghost sm" onClick={() => extend(a)}>+1 oy</button>
                      <button type="button" className="adm-btn ghost sm" onClick={() => patch(a, { status: a.status === "active" ? "blocked" : "active" })}>
                        {a.status === "active" ? "Bloklash" : "Faollashtirish"}
                      </button>
                      <button type="button" className="adm-btn ghost sm" onClick={() => patch(a, { resetPassword: true })}>Yangi parol</button>
                      <button type="button" className="adm-btn soft-danger sm" onClick={() => setConfirmDelete(a.id)}>O&apos;chirish</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- plans ----------

interface PlanDraft {
  id: string;
  name: string;
  price: string;
  sessions: string;
  features: string;
  highlight: boolean;
  active: boolean;
}

const toDraft = (p: Plan): PlanDraft => ({
  id: p.id,
  name: p.name,
  price: String(p.price),
  sessions: String(p.sessions),
  features: p.features.join("\n"),
  highlight: p.highlight,
  active: p.active,
});

function PlansEditor({ plans, onLogout, onSaved }: { plans: Plan[]; onLogout: () => void; onSaved: (p: Plan[]) => void }) {
  const [drafts, setDrafts] = useState<PlanDraft[]>(() => plans.map(toDraft));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDrafts(plans.map(toDraft));
  }, [plans]);

  const edit = (i: number, patch: Partial<PlanDraft>) => setDrafts((d) => d.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const out = await api<Plan[]>("/api/superadmin/plans", onLogout, {
        method: "PUT",
        body: JSON.stringify(
          drafts.map((d) => ({
            ...d,
            price: Number(d.price.replace(/\s/g, "")),
            sessions: Number(d.sessions.replace(/\s/g, "")),
            features: d.features.split("\n"),
          }))
        ),
      });
      onSaved(out);
      setMsg({ ok: true, text: "Tariflar saqlandi. Reklama sahifasida darhol yangilanadi." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Saqlab bo'lmadi" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-5 xl:grid-cols-3">
        {drafts.map((d, i) => (
          <div key={i} className="adm-card">
            <div className="flex items-center justify-between gap-2">
              <h2>{d.name || "Yangi tarif"}</h2>
              <button
                type="button"
                className="adm-btn soft-danger sm"
                disabled={drafts.length <= 1}
                onClick={() => setDrafts((list) => list.filter((_, j) => j !== i))}
              >
                O&apos;chirish
              </button>
            </div>
            <Field label="Nomi"><input className="adm-input" value={d.name} onChange={(e) => edit(i, { name: e.target.value })} /></Field>
            <div className="grid gap-x-3 grid-cols-2">
              <Field label="Narx (so'm / oy)"><input className="adm-input tnum" inputMode="numeric" value={d.price} onChange={(e) => edit(i, { price: e.target.value })} /></Field>
              <Field label="Seanslar / oy"><input className="adm-input tnum" inputMode="numeric" value={d.sessions} onChange={(e) => edit(i, { sessions: e.target.value })} /></Field>
            </div>
            <Field label="Imkoniyatlar" hint="Har qatorga bittadan">
              <textarea className="adm-input" rows={5} value={d.features} onChange={(e) => edit(i, { features: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 mt-4 text-[13.5px]">
              <input type="checkbox" checked={d.highlight} onChange={(e) => edit(i, { highlight: e.target.checked })} /> &quot;Ko&apos;p tanlanadi&quot; belgisi
            </label>
            <label className="flex items-center gap-2 mt-2 text-[13.5px]">
              <input type="checkbox" checked={d.active} onChange={(e) => edit(i, { active: e.target.checked })} /> Saytda ko&apos;rsatish
            </label>
          </div>
        ))}
      </div>
      {msg && <p className={`adm-note ${msg.ok ? "ok" : "err"} !mt-0`}>{msg.text}</p>}
      <div className="flex gap-2">
        <button type="button" className="adm-btn" disabled={busy} onClick={save}>{busy ? "Saqlanmoqda…" : "Saqlash"}</button>
        <button
          type="button"
          className="adm-btn ghost"
          disabled={drafts.length >= 8}
          onClick={() => setDrafts((d) => [...d, { id: "", name: "", price: "0", sessions: "0", features: "", highlight: false, active: true }])}
        >
          Tarif qo&apos;shish
        </button>
      </div>
    </div>
  );
}

// ---------- keys ----------

function IkawnKeyAdd({ onLogout }: { onLogout: () => void }) {
  const [key, setKey] = useState("");
  const [remove, setRemove] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      const out = await api<{ count: number }>("/api/superadmin/ikawn-keys", onLogout, { method: "POST", body: JSON.stringify(body) });
      setMsg({ ok: true, text: `${done}. Jami kalitlar: ${out.count} ta. Ro'yxat 30 soniyada yangilanadi.` });
      setKey("");
      setRemove("");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Saqlab bo'lmadi" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="adm-card max-w-3xl">
      <h2>Kalit qo&apos;shish yoki olib tashlash</h2>
      <p className="sub">Yangi kalit qo&apos;shishdan oldin iKawn orqali tekshiriladi.</p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[240px]">
          <Field label="Yangi iKawn kaliti">
            <input className="adm-input mono" value={key} onChange={(e) => setKey(e.target.value)} placeholder="ik_live_…" autoComplete="off" />
          </Field>
        </div>
        <button type="button" className="adm-btn" disabled={busy || !key.trim()} onClick={() => send({ add: key.trim() }, "Kalit qo'shildi")}>
          Qo&apos;shish
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-[160px]">
          <Field label="Kalit raqami">
            <input className="adm-input tnum" type="number" min={1} value={remove} onChange={(e) => setRemove(e.target.value)} />
          </Field>
        </div>
        <button
          type="button"
          className="adm-btn soft-danger"
          disabled={busy || !Number(remove)}
          onClick={() => send({ remove: Number(remove) }, `${remove}-kalit olib tashlandi`)}
        >
          Olib tashlash
        </button>
      </div>
      {msg && <p className={`adm-note ${msg.ok ? "ok" : "err"}`}>{msg.text}</p>}
    </section>
  );
}

function ServiceKeys({ onLogout }: { onLogout: () => void }) {
  const settings = useAdminSettings(onLogout);
  if (settings.error) return <p className="adm-note err">{settings.error}</p>;
  if (!settings.data) return <p className="muted text-[14px]">Yuklanmoqda…</p>;
  return (
    <KeysPanel
      keys={settings.data.keys}
      photoroomCredits={settings.data.photoroomCredits}
      decartCredits={settings.data.decartCredits}
      onSaved={settings.setData}
      onUnauthorized={onLogout}
    />
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="adm-label">
        {label}
        {hint && <span className="hint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
