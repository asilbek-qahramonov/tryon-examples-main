"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { KeyStatus } from "@/lib/settings";

interface TelegramState {
  token: KeyStatus;
  chatId: string | null;
  bot: string | null;
}
interface FoundChat {
  id: string;
  title: string;
  type: string;
}

const inputClass = "mt-1 w-full border border-neutral-300 rounded-md px-3 py-2";
const cardClass = "bg-white border border-neutral-200 rounded-lg p-5";
const primaryBtn = "py-2.5 px-5 bg-neutral-900 text-white rounded-md text-sm font-medium disabled:opacity-50";
const secondaryBtn = "py-2.5 px-4 border border-neutral-300 rounded-md text-sm hover:bg-neutral-50 disabled:opacity-50";

type Msg = { ok: boolean; text: string } | null;

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <p className={`text-sm mt-3 ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>;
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

  if (loadError) return <p className="text-sm text-red-600">{loadError}</p>;
  if (!state) return <p className="text-sm text-neutral-500">Yuklanmoqda…</p>;

  const ready = Boolean(state.token.source && state.chatId);

  return (
    <div className="grid gap-6 max-w-xl">
      <div className={`rounded-lg px-4 py-3 text-sm ${ready ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
        {ready
          ? `Yoqilgan: har bir yangi buyurtma ${state.bot ? `@${state.bot} orqali ` : ""}Telegram'ga yuboriladi.`
          : "Hali sozlanmagan. Quyidagi 2 qadamni bajaring."}
      </div>

      {/* Step 1: token */}
      <form onSubmit={saveToken} className={cardClass}>
        <h2 className="text-lg font-semibold">1. Bot tokeni</h2>
        <ol className="text-sm text-neutral-600 mt-2 list-decimal pl-5 space-y-1">
          <li>Telegram&apos;da <b>@BotFather</b> ni oching va <code>/newbot</code> yozing.</li>
          <li>Botga nom va <code>_bot</code> bilan tugaydigan username bering.</li>
          <li>BotFather bergan tokenni (<code>123456789:ABC…</code>) shu yerga qo&apos;ying.</li>
        </ol>
        <p className="text-sm mt-4">
          Hozir:{" "}
          {state.token.source ? (
            <span className="font-medium">
              {state.bot ? `@${state.bot}` : "token"} ••••{state.token.last4}
            </span>
          ) : (
            <span className="text-red-600">qo&apos;yilmagan</span>
          )}
        </p>
        <label className="block text-sm text-neutral-600 mt-3">
          Yangi token
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className={`${inputClass} font-mono text-sm`}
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
        <h2 className="text-lg font-semibold">2. Xabar qayerga borsin</h2>
        <p className="text-sm text-neutral-600 mt-2">
          Telegram&apos;da {state.bot ? <b>@{state.bot}</b> : "botingiz"}ni oching va <b>/start</b> yozing
          (yoki botni xodimlar guruhiga qo&apos;shing). Keyin quyidagi tugmani bosing.
        </p>
        <button type="button" onClick={findChats} disabled={busy !== null} className={`${secondaryBtn} mt-4`}>
          {busy === "find" ? "Qidirilmoqda…" : "Chatni topish"}
        </button>

        {chats && chats.length > 0 && (
          <ul className="mt-4 divide-y divide-neutral-200 border border-neutral-200 rounded-md">
            {chats.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="font-medium break-words">{c.title}</span>
                  <span className="text-neutral-400"> · {c.type === "private" ? "shaxsiy" : c.type === "channel" ? "kanal" : "guruh"}</span>
                </span>
                <button type="button" onClick={() => saveChat(c.id)} disabled={busy !== null} className="shrink-0 text-sm px-3 py-1.5 rounded-md bg-neutral-900 text-white disabled:opacity-50">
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
          <label className="block text-sm text-neutral-600">
            Yoki chat ID ni qo&apos;lda yozing
            <input value={chatId} onChange={(e) => setChatId(e.target.value)} className={`${inputClass} font-mono text-sm`} placeholder="123456789 yoki @kanal" />
          </label>
          <button type="submit" disabled={busy !== null} className={`${secondaryBtn} mt-3`}>
            {busy === "chat" ? "Saqlanmoqda…" : "Chat ID ni saqlash"}
          </button>
        </form>
        <Message msg={chatMsg} />
      </div>

      {/* Step 3: test */}
      <div className={`${cardClass} ${ready ? "" : "opacity-50 pointer-events-none"}`}>
        <h2 className="text-lg font-semibold">3. Tekshirish</h2>
        <p className="text-sm text-neutral-600 mt-2">Tanlangan chatga sinov xabari yuboriladi.</p>
        <button type="button" onClick={sendTest} disabled={busy !== null || !ready} className={`${primaryBtn} mt-4`}>
          {busy === "test" ? "Yuborilmoqda…" : "Sinov xabarini yuborish"}
        </button>
        <Message msg={testMsg} />
      </div>
    </div>
  );
}
