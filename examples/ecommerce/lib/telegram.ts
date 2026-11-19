// Server-only Telegram Bot API helpers: new-order alerts for the shop owner.
import { getApiKey, getTelegramChatId } from "./settings-store";
import { Order, formatMoney } from "./orders";

const API = "https://api.telegram.org";
const TIMEOUT_MS = 10_000;

export class TelegramError extends Error {}

async function call<T>(token: string, method: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/bot${token}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new TelegramError("Telegram serveriga ulanib bo'lmadi. Internetni tekshiring");
  }
  const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  if (!data?.ok) {
    const why = data?.description ?? `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 404) throw new TelegramError("Bot tokeni noto'g'ri");
    if (/chat not found/i.test(why)) throw new TelegramError("Chat topilmadi. Avval botga /start yozing yoki botni guruhga qo'shing");
    if (/blocked/i.test(why)) throw new TelegramError("Bot bloklangan. Botni blokdan chiqaring va /start yozing");
    throw new TelegramError(`Telegram xatosi: ${why}`);
  }
  return data.result as T;
}

// Checks a token and returns the bot's @username.
export async function getBotUsername(token: string): Promise<string> {
  const me = await call<{ username: string }>(token, "getMe");
  return me.username;
}

export interface FoundChat {
  id: string;
  title: string;
  type: string;
}

// Chats that recently wrote to the bot (or added it), newest first.
export async function findChats(token: string): Promise<FoundChat[]> {
  type Chat = { id: number; type: string; title?: string; first_name?: string; last_name?: string; username?: string };
  type Update = { message?: { chat: Chat }; channel_post?: { chat: Chat }; my_chat_member?: { chat: Chat } };
  const updates = await call<Update[]>(token, "getUpdates", { limit: 100, allowed_updates: ["message", "channel_post", "my_chat_member"] });
  const seen = new Map<string, FoundChat>();
  for (const u of updates.reverse()) {
    const chat = u.message?.chat ?? u.channel_post?.chat ?? u.my_chat_member?.chat;
    if (!chat || seen.has(String(chat.id))) continue;
    const name = chat.title ?? [chat.first_name, chat.last_name].filter(Boolean).join(" ");
    seen.set(String(chat.id), {
      id: String(chat.id),
      title: (name || chat.username || String(chat.id)) + (chat.username ? ` (@${chat.username})` : ""),
      type: chat.type,
    });
  }
  return [...seen.values()];
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function orderMessage(o: Order): string {
  const lines = [
    `🛍 <b>Yangi buyurtma #${o.number}</b>`,
    "",
    `👤 ${esc(o.customer.name)}`,
    `📞 ${esc(o.customer.phone)}`,
  ];
  if (o.customer.address) lines.push(`📍 ${esc(o.customer.address)}`);
  if (o.customer.comment) lines.push(`💬 ${esc(o.customer.comment)}`);
  lines.push("");
  for (const i of o.items) lines.push(`• ${esc(i.name)} × ${i.qty} — ${formatMoney(i.price * i.qty)}`);
  lines.push("");
  lines.push(`Yetkazib berish: ${o.delivery === 0 ? "bepul" : formatMoney(o.delivery)}`);
  lines.push(`<b>Jami: ${formatMoney(o.total)}</b>`);
  return lines.join("\n");
}

export async function sendTelegram(text: string, token?: string | null, chatId?: string | null): Promise<void> {
  const t = token ?? getApiKey("telegram");
  const c = chatId ?? getTelegramChatId();
  if (!t || !c) throw new TelegramError("Telegram sozlanmagan: bot tokeni va chat ID kerak");
  await call(t, "sendMessage", { chat_id: c, text, parse_mode: "HTML", disable_web_page_preview: true });
}

// Never lets a Telegram problem fail the shopper's order.
export async function notifyNewOrder(order: Order): Promise<void> {
  if (!getApiKey("telegram") || !getTelegramChatId()) return;
  try {
    await sendTelegram(orderMessage(order));
  } catch (err) {
    console.error(`Telegram alert for order #${order.number} failed:`, err instanceof Error ? err.message : err);
  }
}
