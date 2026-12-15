import { NextRequest, NextResponse } from "next/server";
import { isSuperadmin, superUnauthorized } from "@/lib/admin-auth";
import { createAccount, deleteAccount, listAccounts, setApplicationStatus, updateAccount } from "@/lib/saas-store";
import { ValidationError } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

const fail = (err: unknown) =>
  NextResponse.json({ error: err instanceof ValidationError ? err.message : "Saqlab boʻlmadi" }, { status: 400 });

export async function GET(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  return NextResponse.json(listAccounts(), { headers: { "Cache-Control": "no-store" } });
}

// Create a store login. The plain password is returned once, to hand to the store.
export async function POST(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  try {
    const body = await req.json();
    const out = createAccount(body ?? {});
    if (out.account.applicationId) setApplicationStatus(out.account.applicationId, "approved", out.account.id);
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return fail(err);
  }
}

// Body: { id, status?, planId?, paidUntil?, storeName?, resetPassword? }
export async function PATCH(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  try {
    const body = await req.json();
    return NextResponse.json(updateAccount(String(body?.id), body ?? {}), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest) {
  if (!isSuperadmin(req)) return superUnauthorized();
  deleteAccount(req.nextUrl.searchParams.get("id") ?? "");
  return NextResponse.json({ ok: true });
}
