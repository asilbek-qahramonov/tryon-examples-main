import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import { checkIkawnKey, getIkawnKeys, setIkawnKeys } from "@/lib/ikawn-keys";

export const dynamic = "force-dynamic";

// Body: { add: "ik_live_..." } or { remove: <1-based number> }
export async function POST(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  let body: { add?: unknown; remove?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // empty
  }
  const keys = getIkawnKeys();
  if (typeof body.add === "string" && body.add.trim()) {
    const key = body.add.trim();
    if (keys.includes(key)) return NextResponse.json({ error: "Bu kalit allaqachon bor" }, { status: 400 });
    try {
      await checkIkawnKey(key);
    } catch {
      return NextResponse.json({ error: "iKawn bu kalitni qabul qilmadi" }, { status: 400 });
    }
    setIkawnKeys([...keys, key]);
  } else if (typeof body.remove === "number") {
    if (keys.length <= 1) return NextResponse.json({ error: "Oxirgi kalitni oʻchirib boʻlmaydi" }, { status: 400 });
    const drop = body.remove - 1;
    setIkawnKeys(keys.filter((_, i) => i !== drop));
  } else {
    return NextResponse.json({ error: "Notoʻgʻri soʻrov" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, count: getIkawnKeys().length });
}
