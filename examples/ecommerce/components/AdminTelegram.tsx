"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertThresholds, KeyStatus, formatDuration } from "@/lib/settings";

interface TelegramState {
  token: KeyStatus;
  chatId: string | null;
  bot: string | null;
  thresholds: AlertThresholds;
}
interface FoundChat {
  id: string;
  title: string;
  type: string;
}

// Styles live in globals.css under .adm (shared by every admin panel).
const inputClass = "adm-input";
const cardClass = "adm-card";
const primaryBtn = "adm-btn";
const secondaryBtn = "adm-btn ghost";

type Msg = { ok: boolean; text: string } | null;

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <p className={`adm-note ${msg.ok ? "ok" : "err"}`}>{msg.text}</p>;
}

export function TelegramPanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [state, setState] = useState<TelegramState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [chats, setChats] = useState<FoundChat[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tokenMsg, setTokenMsg] = useState<Msg>(null);
  const [chatMsg, setChatMsg] = useState<Msg>(null);
  const [testMsg, setTestMsg] = useState<Msg>(null);
  const [limits, setLimits] = useState({ decart: "", photoroom: "" });
  const [limitsMsg, setLimitsMsg] = useState<Msg>(null);

  // Every call returns either data or an error string; 401 signs the admin out.
  const request = useCallback(
    async <T,>(method: string, body?: unknown): Promise<{ data?: T; error?: string }> => {
      try {
        const res = await fetch("/api/admin/telegram", {
          method,
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
          cache: "no-store",
        });
        if (res.status === 401) {
          onUnauthorized();
          return { error: "" };
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { error: typeof data.error === "string" ? data.error : `Xatolik (${res.status})` };
        return { data };
      } catch {
        return { error: "Server bilan bog'lanib bo'lmadi" };
      }
    },
    [onUnauthorized]
  );

  useEffect(() => {
    request<TelegramState>("GET").then(({ data, error }) => {
      if (data) {
        setState(data);
        setChatId(data.chatId ?? "");
        setLimits({ decart: String(data.thresholds.decart), photoroom: String(data.thresholds.photoroom) });
      } else if (error) setLoadError(error);
    });
  }, [request]);

  async function saveToken(e: FormEvent) {
    e.preventDefault();
    if (!token.trim()) return setTokenMsg({ ok: false, text: "Tokenni kiriting" });
    setBusy("token");
    setTokenMsg(null);
    const { data, error } = await request<TelegramState>("PUT", { token });
    setBusy(null);
    if (data) {
      setState(data);
      setToken("");
      setTokenMsg({ ok: true, text: data.bot ? `Bot ulandi: @${data.bot}` : "Token saqlandi" });
    } else if (error) setTokenMsg({ ok: false, text: error });
  }

  async function saveChat(id: string) {
    setBusy("chat");
    setChatMsg(null);
    const { data, error } = await request<TelegramState>("PUT", { chatId: id });
    setBusy(null);
    if (data) {
      setState(data);
      setChatId(data.chatId ?? "");
      setChatMsg({ ok: true, text: id ? "Chat saqlandi. Endi sinov xabarini yuboring." : "Chat o'chirildi" });
    } else if (error) setChatMsg({ ok: false, text: error });
  }

  async function findChats() {
    setBusy("find");
    setChatMsg(null);
    const { data, error } = await request<{ chats: FoundChat[] }>("POST", { action: "find-chats" });
    setBusy(null);
    if (data) {
      setChats(data.chats);
      if (data.chats.length === 0) {
        setChatMsg({ ok: false, text: "Hech kim topilmadi. Telegram'da botga /start yozing va qayta bosing." });
      }
    } else if (error) setChatMsg({ ok: false, text: error });
  }

  async function sendTest() {
    setBusy("test");
    setTestMsg(null);
    const { data, error } = await request<{ ok: boolean }>("POST", { action: "test" });
    setBusy(null);
    if (data) setTestMsg({ ok: true, text: "Yuborildi! Telegram'ni tekshiring." });
    else if (error) setTestMsg({ ok: false, text: error });
  }

  async function saveLimits(e: FormEvent) {
    e.preventDefault();
    setBusy("limits");
    setLimitsMsg(null);
    const { data, error } = await request<TelegramState>("PUT", { thresholds: limits });
    setBusy(null);
    if (data) {
      setState(data);
      setLimitsMsg({ ok: true, text: "Saqlandi" });
    } else if (error) setLimitsMsg({ ok: false, text: error });
  }

  async function checkNow() {
    setBusy("credits");
    setLimitsMsg(null);
    const { data, error } = await request<{ report: string }>("POST", { action: "credits" });
    setBusy(null);
    if (data) setLimitsMsg({ ok: true, text: "Telegram'ga yuborildi:\n" + data.report });
    else if (error) setLimitsMsg({ ok: false, text: error });
  }

  if (loadError) return <p className="adm-note err">{loadError}</p>;
  if (!state) return <p className="muted text-[14px]">Yuklanmoqda…</p>;

  const ready = Boolean(state.token.source && state.chatId);

  return (
    <div className="grid gap-6 max-w-xl">
      <div className={`adm-note !mt-0 ${ready ? "ok" : "warn"}`}>
        {ready
          ? `Yoqilgan: har bir yangi buyurtma ${state.bot ? `@${state.bot} orqali ` : ""}Telegram'ga yuboriladi.`
          : "Hali sozlanmagan. Quyidagi 2 qadamni bajaring."}
      </div>

      {/* Step 1: token */}
      <form onSubmit={saveToken} className={cardClass}>
        <h2>1. Bot tokeni</h2>
        <ol className="adm-steps">
          <li>Telegram&apos;da <b>@BotFather</b> ni oching va <code>/newbot</code> yozing.</li>
          <li>Botga nom va <code>_bot</code> bilan tugaydigan username bering.</li>
          <li>BotFather bergan tokenni (<code>123456789:ABC…</code>) shu yerga qo&apos;ying.</li>
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className={`adm-badge ${state.token.source ? "on" : "off"}`}>{state.token.source ? "Ulangan" : "Qo'yilmagan"}</span>
          {state.token.source && (
            <span className="muted">
              {state.bot ? `@${state.bot}` : "token"} · <span className="font-mono">••••{state.token.last4}</span>
            </span>
          )}
        </div>
        <label className="adm-label">
          Yangi token
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className={`${inputClass} mono`}
            placeholder="123456789:ABC…"
          />
        </label>
        <Message msg={tokenMsg} />
        <button type="submit" disabled={busy !== null} className={`${primaryBtn} mt-4`}>
          {busy === "token" ? "Tekshirilmoqda…" : "Saqlash"}
        </button>
      </form>

      {/* Step 2: chat */}
      <div className={`${cardClass} ${state.token.source ? "" : "opacity-50 pointer-events-none"}`}>
        <h2>2. Xabar qayerga borsin</h2>
        <p className="sub">
          Telegram&apos;da {state.bot ? <b>@{state.bot}</b> : "botingiz"}ni oching va <b>/start</b> yozing
          (yoki botni xodimlar guruhiga qo&apos;shing). Keyin quyidagi tugmani bosing.
        </p>
        <button type="button" onClick={findChats} disabled={busy !== null} className={`${secondaryBtn} mt-4`}>
          {busy === "find" ? "Qidirilmoqda…" : "Chatni topish"}
        </button>

        {chats && chats.length > 0 && (
          <ul className="adm-rows mt-3">
            {chats.map((c) => (
              <li key={c.id} className="adm-row text-[14px]">
                <span className="min-w-0 flex-1">
                  <span className="font-medium break-words">{c.title}</span>
                  <span className="muted"> · {c.type === "private" ? "shaxsiy" : c.type === "channel" ? "kanal" : "guruh"}</span>
                </span>
                <button type="button" onClick={() => saveChat(c.id)} disabled={busy !== null} className={`adm-btn sm ${state.chatId === c.id ? "ghost" : ""}`}>
                  {state.chatId === c.id ? "Tanlangan" : "Tanlash"}
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveChat(chatId);
          }}
          className="mt-4"
        >
          <label className="adm-label">
            Yoki chat ID ni qo&apos;lda yozing
            <input value={chatId} onChange={(e) => setChatId(e.target.value)} className={`${inputClass} mono`} placeholder="123456789 yoki @kanal" />
          </label>
          <button type="submit" disabled={busy !== null} className={`${secondaryBtn} mt-3`}>
            {busy === "chat" ? "Saqlanmoqda…" : "Chat ID ni saqlash"}
          </button>
        </form>
        <Message msg={chatMsg} />
      </div>

      {/* Step 3: test */}
      <div className={`${cardClass} ${ready ? "" : "opacity-50 pointer-events-none"}`}>
        <h2>3. Tekshirish</h2>
        <p className="sub">Tanlangan chatga sinov xabari yuboriladi.</p>
        <button type="button" onClick={sendTest} disabled={busy !== null || !ready} className={`${primaryBtn} mt-4`}>
          {busy === "test" ? "Yuborilmoqda…" : "Sinov xabarini yuborish"}
        </button>
        <Message msg={testMsg} />
      </div>

      {/* Step 4: low-credit alerts */}
      <form onSubmit={saveLimits} className={`${cardClass} ${ready ? "" : "opacity-50 pointer-events-none"}`}>
        <h2>4. Kredit ogohlantirishlari</h2>
        <p className="sub">
          Kredit shu chegaradan kam qolsa, tugasa yoki hisob to&apos;ldirilsa, Telegram&apos;ga bir martadan xabar keladi.
          Server har 10 daqiqada va har bir kiyib ko&apos;rishdan keyin tekshiradi.
        </p>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <label className="adm-label">
            Jonli kiyib ko&apos;rish (kredit)
            <input
              inputMode="numeric"
              value={limits.decart}
              onChange={(e) => setLimits((l) => ({ ...l, decart: e.target.value }))}
              className={`${inputClass} tnum`}
            />
            <span className="hint">
              {Number(limits.decart) > 0 ? `≈ ${formatDuration(Math.floor(Number(limits.decart) / 2))} video qolganda` : "1 soniya = 2 kredit"}
            </span>
          </label>
          <label className="adm-label">
            Rasmli kiyib ko&apos;rish (kredit)
            <input
              inputMode="numeric"
              value={limits.photoroom}
              onChange={(e) => setLimits((l) => ({ ...l, photoroom: e.target.value }))}
              className={`${inputClass} tnum`}
            />
            <span className="hint">1 rasm = 1 kredit</span>
          </label>
        </div>
        {limitsMsg && <p className={`adm-note ${limitsMsg.ok ? "ok" : "err"} whitespace-pre-line`}>{limitsMsg.text}</p>}
        <div className="flex flex-wrap gap-2 mt-4">
          <button type="submit" disabled={busy !== null} className={primaryBtn}>
            {busy === "limits" ? "Saqlanmoqda…" : "Saqlash"}
          </button>
          <button type="button" onClick={checkNow} disabled={busy !== null} className={secondaryBtn}>
            {busy === "credits" ? "Tekshirilmoqda…" : "Hozir tekshirish"}
          </button>
        </div>
      </form>
    </div>
  );
}
