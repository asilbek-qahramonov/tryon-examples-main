import { NextRequest, NextResponse } from "next/server";
import { isAdminConfigured, isAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    configured: isAdminConfigured(),
    authenticated: isAuthenticated(req),
    autoPrompt: Boolean(process.env.OPENAI_API_KEY),
  });
}
