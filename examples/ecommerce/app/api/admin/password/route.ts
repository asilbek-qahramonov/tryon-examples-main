import { NextRequest, NextResponse } from "next/server";
import { checkPassword, isAuthenticated, setSessionCookie, unauthorized } from "@/lib/admin-auth";
import { ValidationError, setPassword } from "@/lib/settings-store";

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();

  let current = "";
  let next = "";
  try {
    const body = await req.json();
    current = typeof body?.current === "string" ? body.current : "";
    next = typeof body?.next === "string" ? body.next : "";
  } catch {
    // fall through with empty values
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
