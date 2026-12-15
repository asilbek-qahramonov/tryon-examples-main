import { NextRequest, NextResponse } from "next/server";
import { adminIdentity, isAdminConfigured } from "@/lib/admin-auth";
import { findAccount, getPlans } from "@/lib/saas-store";
import { getApiKey } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const who = adminIdentity(req);
  const account = who?.kind === "account" ? findAccount(who.accountId) : undefined;
  return NextResponse.json({
    configured: true,
    ownerConfigured: isAdminConfigured(),
    authenticated: Boolean(who),
    role: who?.kind ?? null,
    store: account ? { name: account.storeName, login: account.login, plan: getPlans().find((p) => p.id === account.planId)?.name ?? account.planId, paidUntil: account.paidUntil } : null,
    autoPrompt: Boolean(getApiKey("openai")),
  });
}
