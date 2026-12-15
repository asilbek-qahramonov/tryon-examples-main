import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import { keyUsage } from "@/lib/ikawn-keys";

export const dynamic = "force-dynamic";

/** Admin only: remaining iKawn seconds per key. */
export async function GET(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  const keys = await keyUsage();
  const ok = keys.filter((k) => k.ok);
  return NextResponse.json(
    {
      keys,
      totalAvailable: ok.reduce((s, k) => s + k.available, 0),
      totalGranted: ok.reduce((s, k) => s + k.granted, 0),
      totalUsed: ok.reduce((s, k) => s + k.used, 0),
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
