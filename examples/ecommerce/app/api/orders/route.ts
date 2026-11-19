import { NextRequest, NextResponse, after } from "next/server";
import { ValidationError, createOrder } from "@/lib/order-store";
import { notifyNewOrder } from "@/lib/telegram";

const MAX_BODY_BYTES = 20_000;

// Public: shoppers place orders here. Prices are recalculated on the server.
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "So'rov juda katta" }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  }

  try {
    const order = await createOrder(body);
    // Tell the shop owner on Telegram after the response, so the shopper never waits on it.
    after(() => notifyNewOrder(order));
    // The shopper only needs the number and total; customer data stays server-side.
    return NextResponse.json({ order: { number: order.number, total: order.total } }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Create order failed:", err);
    return NextResponse.json({ error: "Buyurtmani saqlab bo'lmadi. Qayta urinib ko'ring" }, { status: 500 });
  }
}
