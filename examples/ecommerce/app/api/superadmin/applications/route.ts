import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import { ApplicationStatus, getApplications, setApplicationStatus } from "@/lib/saas-store";
import { ValidationError } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  return NextResponse.json(getApplications(), { headers: { "Cache-Control": "no-store" } });
}

const STATUSES: ApplicationStatus[] = ["new", "contacted", "approved", "rejected"];

// Body: { id, status }
export async function PATCH(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  try {
    const body = await req.json();
    if (!STATUSES.includes(body?.status)) throw new ValidationError("Holat notoʻgʻri");
    return NextResponse.json(setApplicationStatus(String(body.id), body.status));
  } catch (err) {
    const msg = err instanceof ValidationError ? err.message : "Saqlab boʻlmadi";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
