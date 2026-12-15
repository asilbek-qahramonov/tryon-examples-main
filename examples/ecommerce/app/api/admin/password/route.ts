import { NextRequest, NextResponse } from "next/server";
import { adminIdentity, checkPassword, setSessionCookie, unauthorized } from "@/lib/admin-auth";
import { findAccount, setAccountPassword } from "@/lib/saas-store";
import { verifyPasswordHash } from "@/lib/settings-store";
import { ValidationError, setPassword } from "@/lib/settings-store";

export async function POST(req: NextRequest) {
  const who = adminIdentity(req);
  if (!who) return unauthorized();

  let current = "";
  let next = "";
  try {
    const body = await req.json();
    current = typeof body?.current === "string" ? body.current : "";
    next = typeof body?.next === "string" ? body.next : "";
  } catch {
    // fall through with empty values
  }

  if (who.kind === "account") {
    const acc = findAccount(who.accountId);
    if (!acc || !verifyPasswordHash(current, acc.passwordHash)) {
      await new Promise((r) => setTimeout(r, 800));
      return NextResponse.json({ error: "Joriy parol noto'g'ri" }, { status: 400 });
    }
    if (next.length < 8 || next.length > 128) {
      return NextResponse.json({ error: "Yangi parol kamida 8 belgi bo'lishi kerak" }, { status: 400 });
    }
    setAccountPassword(who.accountId, next);
    const r = NextResponse.json({ ok: true });
    setSessionCookie(req, r, who.accountId);
    return r;
  }

  if (!checkPassword(current)) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Joriy parol noto'g'ri" }, { status: 400 });
  }

  try {
    setPassword(next);
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Password change failed:", err);
    return NextResponse.json({ error: "Saqlashda xatolik yuz berdi" }, { status: 500 });
  }

  // The session secret changed with the password: re-issue this browser's cookie.
  const res = NextResponse.json({ ok: true });
  setSessionCookie(req, res);
  return res;
}
