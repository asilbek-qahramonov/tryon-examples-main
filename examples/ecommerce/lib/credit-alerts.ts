// Server-only: tells the shop owner on Telegram when try-on credits run low.
// Each level (low, empty, refilled) is reported once per crossing, never on every check.
import { formatDuration } from "./settings";
import {
  CreditLevel,
  getAlertThresholds,
  getApiKey,
  getCreditAlertState,
  getTelegramChatId,
  setCreditAlertLevel,
} from "./settings-store";
import { getDecartCredits } from "./decart";
import { getCredits as getPhotoroomCredits } from "./photoroom";
import { sendTelegram } from "./telegram";

const MIN_GAP_MS = 60_000; // checks closer together than this are skipped

const g = globalThis as typeof globalThis & { __creditAlertLastRun?: number; __creditAlertRunning?: boolean };

interface Reading {
  service: "decart" | "photoroom";
  credits: number;
}

async function readAll(): Promise<Reading[]> {
  const out: Reading[] = [];
  const decart = await getDecartCredits().catch(() => null);
  if (decart) out.push({ service: "decart", credits: decart.credits });
  const photoroom = await getPhotoroomCredits().catch(() => null);
  if (photoroom) out.push({ service: "photoroom", credits: photoroom.available });
  return out;
}

function describe(r: Reading): string {
  return r.service === "decart"
    ? `${r.credits} kredit (≈ ${formatDuration(Math.floor(r.credits / 2))} jonli video)`
    : `${r.credits} kredit (${r.credits} ta rasm)`;
}

const NAME = { decart: "Jonli kiyib ko'rish (SnapFit)", photoroom: "Rasmli kiyib ko'rish (Photoroom)" } as const;
const TOP_UP = { decart: "platform.decart.ai", photoroom: "app.photoroom.com" } as const;

function message(r: Reading, level: CreditLevel, threshold: number): string {
  if (level === "empty") {
    return `⛔️ <b>${NAME[r.service]} krediti tugadi.</b>\nMijozlar bu usulda kiyib ko'ra olmaydi.\nHisobni to'ldiring: ${TOP_UP[r.service]}`;
  }
  if (level === "low") {
    return `⚠️ <b>${NAME[r.service]} krediti kam qoldi:</b> ${describe(r)}\nChegara: ${threshold} kredit. Hisobni to'ldiring: ${TOP_UP[r.service]}`;
  }
  return `✅ <b>${NAME[r.service]} hisobi to'ldirildi:</b> ${describe(r)}`;
}

const RANK: Record<CreditLevel, number> = { ok: 0, low: 1, empty: 2 };

// Safe to call often: throttled, never throws, does nothing until Telegram is set up.
export async function checkCreditAlerts(): Promise<void> {
  if (!getApiKey("telegram") || !getTelegramChatId()) return;
  const now = Date.now();
  if (g.__creditAlertRunning || (g.__creditAlertLastRun && now - g.__creditAlertLastRun < MIN_GAP_MS)) return;
  g.__creditAlertRunning = true;
  g.__creditAlertLastRun = now;
  try {
    const thresholds = getAlertThresholds();
    const state = getCreditAlertState();
    for (const r of await readAll()) {
      const threshold = thresholds[r.service];
      const level: CreditLevel = r.credits <= 0 ? "empty" : r.credits < threshold ? "low" : "ok";
      const before = state[r.service] ?? "ok";
      if (level === before) continue;
      // Warn when it gets worse; announce a refill only after a warning was sent.
      if (RANK[level] > RANK[before] || (level === "ok" && before !== "ok")) {
        await sendTelegram(message(r, level, threshold));
      }
      setCreditAlertLevel(r.service, level);
    }
  } catch (err) {
    console.error("Credit alert check failed:", err instanceof Error ? err.message : err);
  } finally {
    g.__creditAlertRunning = false;
  }
}

// One-off status report for the admin's "check now" button.
export async function sendCreditReport(): Promise<string> {
  const readings = await readAll();
  if (readings.length === 0) throw new Error("Hech qanday kredit ma'lumoti olinmadi");
  const t = getAlertThresholds();
  const lines = ["📊 <b>Kreditlar holati</b>", ""];
  for (const r of readings) {
    const flag = r.credits <= 0 ? "⛔️" : r.credits < t[r.service] ? "⚠️" : "✅";
    lines.push(`${flag} ${NAME[r.service]}: ${describe(r)}`);
  }
  const text = lines.join("\n");
  await sendTelegram(text);
  return text.replace(/<[^>]+>/g, "");
}

// Background check every 10 minutes, started once per server process.
const g2 = globalThis as typeof globalThis & { __creditAlertTimer?: ReturnType<typeof setInterval> };
export function startCreditAlertTimer(): void {
  if (g2.__creditAlertTimer) return;
  g2.__creditAlertTimer = setInterval(() => void checkCreditAlerts(), 10 * 60 * 1000);
  setTimeout(() => void checkCreditAlerts(), 15_000);
}
