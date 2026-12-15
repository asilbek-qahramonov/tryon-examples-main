import { NextRequest, NextResponse } from "next/server";
import { createDecartClient } from "@decartai/sdk";
import { isAuthenticated, isSuperadmin, superUnauthorized, unauthorized } from "@/lib/admin-auth";
import {
  ValidationError,
  getDelivery,
  keyStatus,
  setApiKey,
  setDelivery,
} from "@/lib/settings-store";
import { getCredits } from "@/lib/photoroom";
import { getDecartCredits } from "@/lib/decart";

export const dynamic = "force-dynamic";

async function snapshot() {
  return {
    delivery: getDelivery(),
    keys: { decart: keyStatus("decart"), openai: keyStatus("openai"), photoroom: keyStatus("photoroom") },
    // Remaining credits; null when there's no key or the service can't be reached.
    photoroomCredits: await getCredits().catch(() => null),
    decartCredits: await getDecartCredits().catch(() => null),
  };
}

export async function GET(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();
  return NextResponse.json(await snapshot());
}

// Body: { delivery?: {...} } or { key: "decart" | "openai" | "photoroom", value: string }.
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
    } else if (body.key === "decart" || body.key === "openai" || body.key === "photoroom") {
      if (!isSuperadmin(req)) return superUnauthorized();
      const value = typeof body.value === "string" ? body.value.trim() : "";
      if (value && body.key === "photoroom") {
        try {
          await getCredits(value);
        } catch {
          throw new ValidationError("Photoroom bu kalitni qabul qilmadi. Kalitni tekshirib qayta kiriting");
        }
      }
      if (value && body.key === "decart") {
        // Check the key works before saving it, so a typo can't break try-on.
        try {
          await createDecartClient({ apiKey: value }).tokens.create();
        } catch {
          throw new ValidationError("SnapFit bu kalitni qabul qilmadi. Kalitni tekshirib qayta kiriting");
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

  return NextResponse.json(await snapshot());
}
