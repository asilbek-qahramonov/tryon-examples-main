"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { DeliverySettings, KeyStatus, SETTINGS_LIMITS } from "@/lib/settings";

interface SettingsSnapshot {
  delivery: DeliverySettings;
  keys: { decart: KeyStatus; openai: KeyStatus };
}

const inputClass = "mt-1 w-full border border-neutral-300 rounded-md px-3 py-2";
const cardClass = "bg-white border border-neutral-200 rounded-lg p-5";
const primaryBtn =
  "py-2.5 px-5 bg-neutral-900 text-white rounded-md text-sm font-medium disabled:opacity-50";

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
  return <p className={`text-sm mt-3 ${ok ? "text-green-700" : "text-red-600"}`}>{text}</p>;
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
      <h2 className="text-lg font-semibold">Yetkazib berish</h2>
      <p className="text-sm text-neutral-500 mt-1">
        Bu ma&apos;lumot do&apos;kon sahifasining tepasida va afzalliklar qatorida ko&apos;rinadi.
      </p>

      <label className="flex items-center gap-3 mt-5 text-sm">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
          className="w-4 h-4"
        />
        Yetkazib berish xizmati bor
      </label>

      <fieldset disabled={!form.enabled} className="disabled:opacity-50">
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          <label className="block text-sm text-neutral-600">
            Yetkazib berish narxi ($)
            <input
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
              className={inputClass}
              placeholder="5"
            />
          </label>
          <label className="block text-sm text-neutral-600">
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
        <p className="text-xs text-neutral-400 mt-1">Bepul chegara kerak bo&apos;lmasa, 0 yozing.</p>

        <label className="block text-sm text-neutral-600 mt-4">
          Yetkazib berish muddati
          <input
            value={form.days}
            maxLength={SETTINGS_LIMITS.textMax}
            onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))}
            className={inputClass}
            placeholder="1–3 kun"
          />
        </label>
        <label className="block text-sm text-neutral-600 mt-4">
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
    title: "Decart API kaliti",
    hint: "Kiyib ko'rish uchun majburiy. platform.decart.ai → API Keys bo'limidan olinadi.",
    placeholder: "dct_…",
  },
  openai: {
    title: "OpenAI API kaliti",
    hint: "Ixtiyoriy. Mahsulot qo'shganda promptni rasmdan avtomatik yozish uchun. platform.openai.com → API keys.",
    placeholder: "sk-…",
  },
} as const;

export function KeysPanel({
  keys,
  onSaved,
  onUnauthorized,
}: {
  keys: SettingsSnapshot["keys"];
  onSaved: (data: SettingsSnapshot) => void;
  onUnauthorized: () => void;
}) {
  return (
    <div className="grid gap-6 max-w-xl">
      {(["decart", "openai"] as const).map((name) => (
        <KeyForm key={name} name={name} status={keys[name]} onSaved={onSaved} onUnauthorized={onUnauthorized} />
      ))}
    </div>
  );
}

function KeyForm({
  name,
  status,
  onSaved,
  onUnauthorized,
}: {
  name: "decart" | "openai";
  status: KeyStatus;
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
      <h2 className="text-lg font-semibold">{info.title}</h2>
      <p className="text-sm text-neutral-500 mt-1">{info.hint}</p>

      <p className="text-sm mt-4">
        Hozir:{" "}
        {status.source ? (
          <span className="font-medium">
            ••••{status.last4}{" "}
            <span className="text-neutral-500 font-normal">
              ({status.source === "admin" ? "admin panelda qo'yilgan" : ".env.local faylidan"})
            </span>
          </span>
        ) : (
          <span className="text-red-600">qo&apos;yilmagan</span>
        )}
      </p>

      <label className="block text-sm text-neutral-600 mt-4">
        Yangi kalit
        <input
          type="password"
          autoComplete="off"
          value={value}
          maxLength={SETTINGS_LIMITS.keyMax}
          onChange={(e) => setValue(e.target.value)}
          className={`${inputClass} font-mono text-sm`}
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
            className="py-2.5 px-4 border border-neutral-300 rounded-md text-sm disabled:opacity-50"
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
      <h2 className="text-lg font-semibold">Parolni o&apos;zgartirish</h2>
      <p className="text-sm text-neutral-500 mt-1">
        Parol o&apos;zgargach, boshqa qurilmalardagi kirishlar bekor bo&apos;ladi.
      </p>
      <label className="block text-sm text-neutral-600 mt-4">
        Joriy parol
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
      </label>
      <label className="block text-sm text-neutral-600 mt-4">
        Yangi parol
        <input type="password" autoComplete="new-password" value={next} maxLength={SETTINGS_LIMITS.passwordMax} onChange={(e) => setNext(e.target.value)} className={inputClass} />
      </label>
      <label className="block text-sm text-neutral-600 mt-4">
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
