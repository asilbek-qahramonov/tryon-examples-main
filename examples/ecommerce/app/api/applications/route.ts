import { NextRequest, NextResponse } from "next/server";
import { addApplication, getPlans } from "@/lib/saas-store";
import { ValidationError, getApiKey, getTelegramChatId } from "@/lib/settings-store";
import { sendTelegram } from "@/lib/telegram";

/** Public: a store leaves an application on the landing page. */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Notoʻgʻri soʻrov" }, { status: 400 });
  }
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true }); // bot trap
  try {
    const app = addApplication(body);
    const plan = getPlans().find((p) => p.id === app.planId)?.name ?? app.planId;
    // Tell the superadmin on Telegram when a bot is configured; never block the reply on it.
    if (getApiKey("telegram") && getTelegramChatId()) {
      const lines = ["Yangi ariza (SnapFit)", `${app.storeName}: ${app.name}`, `Tel: ${app.phone}`];
      if (app.city) lines.push(`Shahar: ${app.city}`);
      lines.push(`Tarif: ${plan}`);
      if (app.comment) lines.push(`Izoh: ${app.comment}`);
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      sendTelegram(esc(lines.join("\n"))).catch(() => undefined);
    }
    return NextResponse.json({ ok: true, id: app.id });
  } catch (err) {
    const msg = err instanceof ValidationError ? err.message : "Arizani saqlab boʻlmadi";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
