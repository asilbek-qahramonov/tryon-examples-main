import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import { getPlans, setPlans } from "@/lib/saas-store";
import { ValidationError } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  return NextResponse.json(getPlans());
}

// Body: Plan[] — replaces the whole list shown on the landing page.
export async function PUT(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  try {
    return NextResponse.json(setPlans(await req.json()));
  } catch (err) {
    return NextResponse.json({ error: err instanceof ValidationError ? err.message : "Saqlab boʻlmadi" }, { status: 400 });
  }
}
