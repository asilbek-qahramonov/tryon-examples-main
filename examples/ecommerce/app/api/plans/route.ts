import { NextResponse } from "next/server";
import { getPlans } from "@/lib/saas-store";

export const dynamic = "force-dynamic";

/** Public: active plans for the landing page. */
export async function GET() {
  return NextResponse.json(getPlans().filter((p) => p.active));
}
