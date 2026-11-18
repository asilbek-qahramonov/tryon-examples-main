import { NextRequest, NextResponse } from "next/server";
import { isAdminConfigured, isAuthenticated } from "@/lib/admin-auth";
import { getApiKey } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    configured: isAdminConfigured(),
    authenticated: isAuthenticated(req),
    autoPrompt: Boolean(getApiKey("openai")),
  });
}
