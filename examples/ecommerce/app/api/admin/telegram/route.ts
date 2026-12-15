import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import {
  ValidationError,
  getAlertThresholds,
  getApiKey,
  getTelegramChatId,
  keyStatus,
  setAlertThresholds,
  setApiKey,
  setTelegramChatId,
} from "@/lib/settings-store";
import { TelegramError, findChats, getBotUsername, sendTelegram } from "@/lib/telegram";
import { checkCreditAlerts, sendCreditReport } from "@/lib/credit-alerts";

export const dynamic = "force-dynamic";

async function snapshot() {
  const token = getApiKey("telegram");
  let bot: string | null = null;
  if (token) bot = await getBotUsername(token).catch(() => null);
  return { token: keyStatus("telegram"), chatId: getTelegramChatId(), bot, thresholds: getAlertThresholds() };
}

function fail(err: unknown) {
  if (err instanceof ValidationError || err instanceof TelegramError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  console.error("Telegram settings failed:", err);
  return NextResponse.json({ error: "Xatolik yuz berdi" }, { status: 500 });
}

export async function GET(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  return NextResponse.json(await snapshot());
}

// Body: { token: string }, { chatId: string } (empty clears) or { thresholds: { decart, photoroom } }.
export async function PUT(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  try {
    if (typeof body.token === "string") {
      const token = body.token.trim();
      if (token) {
        if (!/^\d{5,15}:[A-Za-z0-9_-]{20,100}$/.test(token)) {
          throw new ValidationError("Token ko'rinishi noto'g'ri. U 123456789:ABC… shaklida bo'ladi");
        }
        await getBotUsername(token); // reject a token Telegram doesn't know
      }
      setApiKey("telegram", token);
    } else if (typeof body.chatId === "string") {
      setTelegramChatId(body.chatId);
    } else if (body.thresholds && typeof body.thresholds === "object") {
      setAlertThresholds(body.thresholds as Record<string, unknown>);
    } else {
      return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
    }
  } catch (err) {
    return fail(err);
  }
  return NextResponse.json(await snapshot());
}

// Body: { action: "find-chats" | "test" | "credits" }.
export async function POST(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = getApiKey("telegram");
  if (!token) return NextResponse.json({ error: "Avval bot tokenini saqlang" }, { status: 400 });

  try {
    if (body.action === "find-chats") {
      return NextResponse.json({ chats: await findChats(token) });
    }
    if (body.action === "credits") {
      const report = await sendCreditReport();
      void checkCreditAlerts(); // also record the current level, so the next warning fires correctly
      return NextResponse.json({ ok: true, report });
    }
    if (body.action === "test") {
      await sendTelegram("✅ Sinov xabari: do'kon buyurtmalari shu chatga keladi.");
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  } catch (err) {
    return fail(err);
  }
}
