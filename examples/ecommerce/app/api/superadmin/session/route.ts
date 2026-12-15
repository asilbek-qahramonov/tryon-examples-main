import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, isSuperadminConfigured } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({ configured: isSuperadminConfigured(), authenticated: isSuperadmin(req) });
}
