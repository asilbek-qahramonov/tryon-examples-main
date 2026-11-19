import { NextRequest, NextResponse, after } from "next/server";
import { checkCreditAlerts } from "@/lib/credit-alerts";
import { readProducts } from "@/lib/product-store";
import { PhotoroomError, photoTryOn, readProductImage } from "@/lib/photoroom";

const MAX_PERSON_BYTES = 8 * 1024 * 1024;
const PERSON_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Every call spends a paid Photoroom credit, so each visitor gets a few per window.
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function allow(ip: string): boolean {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= PER_WINDOW) {
    recent.set(ip, hits);
    return false;
  }
  hits.push(now);
  recent.set(ip, hits);
  return true;
}

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

// Multipart: productId, person (the shopper's photo). Returns the result as PNG.
export async function POST(req: NextRequest) {
  let productId = "";
  let person: File | null = null;
  try {
    const form = await req.formData();
    productId = String(form.get("productId") ?? "");
    const p = form.get("person");
    person = p instanceof File ? p : null;
  } catch {
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  }

  if (!person || person.size === 0) return NextResponse.json({ error: "Rasmingizni tanlang" }, { status: 400 });
  if (person.size > MAX_PERSON_BYTES) return NextResponse.json({ error: "Rasm 8 MB dan oshmasin" }, { status: 400 });
  if (!PERSON_TYPES.includes(person.type)) {
    return NextResponse.json({ error: "Faqat JPG, PNG yoki WEBP rasm" }, { status: 400 });
  }

  const product = (await readProducts()).find((p) => p.id === productId);
  if (!product) return NextResponse.json({ error: "Mahsulot topilmadi" }, { status: 404 });

  if (!allow(clientIp(req))) {
    return NextResponse.json(
      { error: "Ko'p urinib ko'rdingiz. 10 daqiqadan keyin yana urinib ko'ring" },
      { status: 429 }
    );
  }

  try {
    const garment = await readProductImage(product.image);
    const png = await photoTryOn(garment, person);
    after(() => checkCreditAlerts()); // one credit was just spent
    return new NextResponse(png, {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof PhotoroomError) {
      console.error("Photo try-on failed:", err.message);
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Photo try-on failed:", err);
    return NextResponse.json({ error: "Rasm yaratilmadi. Qayta urinib ko'ring" }, { status: 500 });
  }
}
