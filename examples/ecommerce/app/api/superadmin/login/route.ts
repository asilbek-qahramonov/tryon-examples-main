import { NextRequest, NextResponse } from "next/server";
import { checkSuperadmin, clearSuperadminCookie, isSuperadminConfigured, setSuperadminCookie } from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  if (!isSuperadminConfigured()) {
    return NextResponse.json({ error: "SUPERADMIN_LOGIN va SUPERADMIN_PASSWORD .env.local fayliga yozilmagan" }, { status: 503 });
  }
  let login = "";
  let password = "";
  try {
    const body = await req.json();
    login = typeof body?.login === "string" ? body.login : "";
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    // empty
  }
  if (!checkSuperadmin(login, password)) {
    await new Promise((r) => setTimeout(r, 900));
    return NextResponse.json({ error: "Login yoki parol notoʻgʻri" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  setSuperadminCookie(req, res);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  clearSuperadminCookie(res);
  return res;
}
