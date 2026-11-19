import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated, unauthorized } from "@/lib/admin-auth";
import { readOrders } from "@/lib/order-store";

export const dynamic = "force-dynamic";

// Newest first.
export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();
  const orders = await readOrders();
  return NextResponse.json({ orders: orders.reverse() });
}
