import { NextRequest, NextResponse } from "next/server";
import {
  checkPassword,
  clearSessionCookie,
  isAdminConfigured,
  setSessionCookie,
} from "@/lib/admin-auth";
import { verifyAccount } from "@/lib/saas-store";

export async function POST(req: NextRequest) {
  let login = "";
  let password = "";
  try {
    const body = await req.clone().json();
    login = typeof body?.login === "string" ? body.login.trim() : "";
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    // fall through
  }
  // A store account created by the superadmin.
  if (login && login.toLowerCase() !== "admin") {
    const account = verifyAccount(login, password);
    if (!account) {
      await new Promise((r) => setTimeout(r, 800));
      return NextResponse.json({ error: "Login yoki parol notoʻgʻri, yoki hisob bloklangan" }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true });
    setSessionCookie(req, res, account.id);
    return res;
  }

  if (!isAdminConfigured()) {
    return NextResponse.json(
      { error: "ADMIN_PASSWORD .env.local fayliga yozilmagan" },
      { status: 503 }
    );
  }

  if (!checkPassword(password)) {
    // Slow down password guessing.
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Parol noto'g'ri" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  setSessionCookie(req, res);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
