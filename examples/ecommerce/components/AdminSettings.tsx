"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { DeliverySettings, KeyStatus, SETTINGS_LIMITS, formatDuration } from "@/lib/settings";

interface SettingsSnapshot {
  delivery: DeliverySettings;
  keys: { decart: KeyStatus; openai: KeyStatus; photoroom: KeyStatus };
  photoroomCredits: { available: number; subscription: number } | null;
  decartCredits: { credits: number; seconds: number } | null;
}

type KeyName = keyof SettingsSnapshot["keys"];

// Styles live in globals.css under .adm (shared by every admin panel).
const inputClass = "adm-input";
const cardClass = "adm-card";
const primaryBtn = "adm-btn";

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") return data.error;
  } catch {
    // not JSON
  }
  return `Xatolik (${res.status})`;
}

function Message({ ok, text }: { ok: boolean; text: string }) {
  return <p className={`adm-note ${ok ? "ok" : "err"}`}>{text}</p>;
}

// Loads the admin-only settings once and hands them to each panel.
export function useAdminSettings(onUnauthorized: () => void) {
  const [data, setData] = useState<SettingsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) throw new Error(await readError(res));
      setData(await res.json());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sozlamalarni yuklab bo'lmadi");
    }
  }, [onUnauthorized]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, setData, error };
}

async function saveSettings(body: unknown): Promise<{ ok: true; data: SettingsSnapshot } | { ok: false; error: string; status: number }> {
  try {
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, error: await readError(res), status: res.status };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, error: "Server bilan bog'lanib bo'lmadi", status: 0 };
  }
}

// ---------- delivery ----------

export function DeliveryPanel({
  initial,
  onSaved,
  onUnauthorized,
}: {
  initial: DeliverySettings;
  onSaved: (data: SettingsSnapshot) => void;
  onUnauthorized: () => void;
}) {
  const [form, setForm] = useState({
    enabled: initial.enabled,
    price: String(initial.price),
    freeFrom: String(initial.freeFrom),
    days: initial.days,
    regions: initial.regions,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result = await saveSettings({ delivery: form });
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setMsg({ ok: true, text: "Saqlandi. Do'kon sahifasida yangilandi." });
    } else if (result.status === 401) {
      onUnauthorized();
    } else {
      setMsg({ ok: false, text: result.error });
    }
  }

  return (
    <form onSubmit={submit} className={`${cardClass} max-w-xl`}>
      <h2>Yetkazib berish</h2>
      <p className="sub">
        Bu ma&apos;lumot do&apos;kon sahifasining tepasida va afzalliklar qatorida ko&apos;rinadi.
      </p>

      <label className="adm-switch mt-5">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
        />
        <span className="track" aria-hidden="true" />
        <span>
          <b className="block text-[14px] font-medium">Yetkazib berish xizmati</b>
          <span className="block text-[12.5px] muted">{form.enabled ? "Yoqilgan — mijozdan manzil so'raladi" : "O'chiq — faqat do'kondan olib ketish"}</span>
        </span>
      </label>

      <fieldset disabled={!form.enabled} className="disabled:opacity-50">
        <div className="grid sm:grid-cols-2 gap-x-4">
          <label className="adm-label">
            Yetkazib berish narxi ($)
            <input
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              className={inputClass}
              placeholder="5"
            />
          </label>
          <label className="adm-label">
            Bepul, agar buyurtma ($) dan ko&apos;p bo&apos;lsa
            <input
              inputMode="decimal"
              value={form.freeFrom}
              onChange={(e) => setForm((f) => ({ ...f, freeFrom: e.target.value }))}
              className={inputClass}
              placeholder="100"
            />
          </label>
        </div>
        <p className="text-[12px] muted mt-1.5">Bepul chegara kerak bo&apos;lmasa, 0 yozing.</p>

        <label className="adm-label">
          Yetkazib berish muddati
          <input
            value={form.days}
            maxLength={SETTINGS_LIMITS.textMax}
            onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))}
            className={inputClass}
            placeholder="1–3 kun"
          />
        </label>
        <label className="adm-label">
          Hudud
          <input
            value={form.regions}
            maxLength={SETTINGS_LIMITS.textMax}
            onChange={(e) => setForm((f) => ({ ...f, regions: e.target.value }))}
            className={inputClass}
            placeholder="O'zbekiston bo'ylab"
          />
        </label>
      </fieldset>

      {msg && <Message {...msg} />}
      <button type="submit" disabled={busy} className={`${primaryBtn} mt-5`}>
        {busy ? "Saqlanmoqda…" : "Saqlash"}
      </button>
    </form>
  );
}

// ---------- API keys ----------

const KEY_INFO = {
  decart: {
    title: "SnapFit API kaliti",
    hint: "Kiyib ko'rish uchun majburiy. platform.decart.ai → API Keys bo'limidan olinadi.",
    placeholder: "dct_…",
  },
  openai: {
    title: "OpenAI API kaliti",
    hint: "Ixtiyoriy. Mahsulot qo'shganda promptni rasmdan avtomatik yozish uchun. platform.openai.com → API keys.",
    placeholder: "sk-…",
  },
  photoroom: {
    title: "Photoroom API kaliti",
    hint: "Rasmda kiyib ko'rish uchun (1 rasm = 1 kredit). photoroom.com/api → Dashboard → API keys.",
    placeholder: "sk_pr_…",
  },
} as const;

export function KeysPanel({
  keys,
  photoroomCredits,
  decartCredits,
  onSaved,
  onUnauthorized,
}: {
  keys: SettingsSnapshot["keys"];
  photoroomCredits: SettingsSnapshot["photoroomCredits"];
  decartCredits: SettingsSnapshot["decartCredits"];
  onSaved: (data: SettingsSnapshot) => void;
  onUnauthorized: () => void;
}) {
  return (
    <div className="grid gap-5 max-w-3xl lg:grid-cols-2 items-start">
      {(["decart", "photoroom", "openai"] as const).map((name) => (
        <KeyForm
          key={name}
          name={name}
          status={keys[name]}
          extra={
            name === "decart" && decartCredits ? (
              <div className="mt-4 rounded-[12px] bg-[color:var(--paper)] border border-[color:var(--line)] px-4 py-3">
                <div className="flex items-baseline justify-between text-[13.5px]">
                  <span>Qolgan kredit</span>
                  <b className="text-[18px] font-medium tnum">{decartCredits.credits.toLocaleString("en-US").replace(/,/g, " ")}</b>
                </div>
                <p className="text-[12.5px] muted mt-1">
                  ≈ <b className="text-[color:var(--ink)] font-medium">{formatDuration(decartCredits.seconds)}</b> jonli kiyib ko&apos;rish
                  · ${(decartCredits.credits / 100).toFixed(2)}
                </p>
                <p className="text-[11.5px] muted mt-1">1 soniya = 2 kredit ($0.02). platform.decart.ai da to&apos;ldiriladi.</p>
              </div>
            ) : name === "photoroom" && photoroomCredits ? (
              <div className="mt-4">
                <div className="flex items-baseline justify-between text-[13.5px]">
                  <span>Qolgan kredit</span>
                  <span className="tnum"><b className="text-[18px] font-medium">{photoroomCredits.available}</b> / {photoroomCredits.subscription}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[color:var(--sand)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[color:var(--ink)]"
                    style={{ width: `${Math.min(100, (photoroomCredits.available / Math.max(1, photoroomCredits.subscription)) * 100)}%` }}
                  />
                </div>
                <p className="text-[12px] muted mt-1.5">Yana {photoroomCredits.available} ta rasm yaratish mumkin</p>
              </div>
            ) : null
          }
          onSaved={onSaved}
          onUnauthorized={onUnauthorized}
        />
      ))}
    </div>
  );
}

function KeyForm({
  name,
  status,
  extra,
  onSaved,
  onUnauthorized,
}: {
  name: KeyName;
  status: KeyStatus;
  extra?: React.ReactNode;
  onSaved: (data: SettingsSnapshot) => void;
  onUnauthorized: () => void;
}) {
  const info = KEY_INFO[name];
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(next: string) {
    setBusy(true);
    setMsg(null);
    const result = await saveSettings({ key: name, value: next });
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setValue("");
      setMsg({ ok: true, text: next ? "Kalit saqlandi va ishlayapti." : "Panelda qo'yilgan kalit o'chirildi." });
    } else if (result.status === 401) {
      onUnauthorized();
    } else {
      setMsg({ ok: false, text: result.error });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setMsg({ ok: false, text: "Kalitni kiriting" });
      return;
    }
    save(value);
  }

  return (
    <form onSubmit={submit} className={cardClass}>
      <h2>{info.title}</h2>
      <p className="sub">{info.hint}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px]">
        <span className={`adm-badge ${status.source ? "on" : "off"}`}>{status.source ? "Ulangan" : "Qo'yilmagan"}</span>
        {status.source && (
          <span className="muted">
            <span className="tnum font-mono">••••{status.last4}</span> ·{" "}
            {status.source === "admin" ? "admin panelda qo'yilgan" : ".env.local faylidan"}
          </span>
        )}
      </div>
      {extra}

      <label className="adm-label">
        Yangi kalit
        <input
          type="password"
          autoComplete="off"
          value={value}
          maxLength={SETTINGS_LIMITS.keyMax}
          onChange={(e) => setValue(e.target.value)}
          className={`${inputClass} mono`}
          placeholder={info.placeholder}
        />
      </label>

      {msg && <Message {...msg} />}
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? "Tekshirilmoqda…" : "Saqlash"}
        </button>
        {status.source === "admin" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save("")}
            className="adm-btn ghost"
          >
            Panel kalitini o&apos;chirish
          </button>
        )}
      </div>
    </form>
  );
}

// ---------- password ----------

export function PasswordPanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!current) return setMsg({ ok: false, text: "Joriy parolni kiriting" });
    if (next.length < SETTINGS_LIMITS.passwordMin) {
      return setMsg({ ok: false, text: `Yangi parol kamida ${SETTINGS_LIMITS.passwordMin} belgi bo'lishi kerak` });
    }
    if (next !== repeat) return setMsg({ ok: false, text: "Yangi parollar bir xil emas" });

    setBusy(true);
    try {
      const res = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) return setMsg({ ok: false, text: await readError(res) });
      setCurrent("");
      setNext("");
      setRepeat("");
      setMsg({ ok: true, text: "Parol o'zgartirildi. Keyingi safar yangi parol bilan kirasiz." });
    } catch {
      setMsg({ ok: false, text: "Server bilan bog'lanib bo'lmadi" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${cardClass} max-w-md`}>
      <h2>Parolni o&apos;zgartirish</h2>
      <p className="sub">
        Parol o&apos;zgargach, boshqa qurilmalardagi kirishlar bekor bo&apos;ladi.
      </p>
      <label className="adm-label">
        Joriy parol
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
      </label>
      <label className="adm-label">
        Yangi parol
        <input type="password" autoComplete="new-password" value={next} maxLength={SETTINGS_LIMITS.passwordMax} onChange={(e) => setNext(e.target.value)} className={inputClass} />
      </label>
      <label className="adm-label">
        Yangi parolni takrorlang
        <input type="password" autoComplete="new-password" value={repeat} maxLength={SETTINGS_LIMITS.passwordMax} onChange={(e) => setRepeat(e.target.value)} className={inputClass} />
      </label>
      {msg && <Message {...msg} />}
      <button type="submit" disabled={busy} className={`${primaryBtn} mt-5`}>
        {busy ? "Saqlanmoqda…" : "Parolni o'zgartirish"}
      </button>
    </form>
  );
}
