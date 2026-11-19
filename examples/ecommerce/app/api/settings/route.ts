import { NextResponse } from "next/server";
import { getApiKey, getDelivery } from "@/lib/settings-store";

export const dynamic = "force-dynamic";

// Public store settings for the storefront. Never put secrets here.
export async function GET() {
  return NextResponse.json({
    delivery: getDelivery(),
    // Only whether photo try-on is switched on, never the key itself.
    photoTryOn: Boolean(getApiKey("photoroom")),
  });
}
