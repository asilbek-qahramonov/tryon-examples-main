import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated, unauthorized } from "@/lib/admin-auth";
import { NotFoundError, ValidationError, setOrderStatus } from "@/lib/order-store";

type Params = { params: Promise<{ id: string }> };

// Body: { status: "new" | "confirmed" | "shipping" | "delivered" | "cancelled" }
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!isAuthenticated(req)) return unauthorized();
  const { id } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const order = await setOrderStatus(id, body?.status);
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof NotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("Update order failed:", err);
    return NextResponse.json({ error: "Saqlashda xatolik yuz berdi" }, { status: 500 });
  }
}
