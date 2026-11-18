import { NextRequest, NextResponse } from "next/server";
import { createDecartClient } from "@decartai/sdk";
import { isAuthenticated, unauthorized } from "@/lib/admin-auth";
import {
  ValidationError,
  getDelivery,
  keyStatus,
  setApiKey,
  setDelivery,
} from "@/lib/settings-store";

export const dynamic = "force-dynamic";

function snapshot() {
  return {
    delivery: getDelivery(),
    keys: { decart: keyStatus("decart"), openai: keyStatus("openai") },
  };
}

export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();
  return NextResponse.json(snapshot());
}

// Body: { delivery?: {...} } or { key: "decart" | "openai", value: string }.
// An empty key value removes the admin-set key.
export async function PUT(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  }

  try {
    if (body.delivery && typeof body.delivery === "object") {
      setDelivery(body.delivery as Record<string, unknown>);
    } else if (body.key === "decart" || body.key === "openai") {
      const value = typeof body.value === "string" ? body.value.trim() : "";
      if (value && body.key === "decart") {
        // Check the key works before saving it, so a typo can't break try-on.
        try {
          await createDecartClient({ apiKey: value }).tokens.create();
        } catch {
          throw new ValidationError("Decart bu kalitni qabul qilmadi. Kalitni tekshirib qayta kiriting");
        }
      }
      setApiKey(body.key, value);
    } else {
      return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Settings save failed:", err);
    return NextResponse.json({ error: "Saqlashda xatolik yuz berdi" }, { status: 500 });
  }

  return NextResponse.json(snapshot());
}
