// Server-only Photoroom helpers: photo virtual try-on (one still image per call).
// Each successful try-on costs one Photoroom credit.
import { promises as fs } from "fs";
import path from "path";
import { getApiKey } from "./settings-store";
import { readUploadedImage } from "./product-store";

const BASE = "https://image-api.photoroom.com";
const TIMEOUT_MS = 120_000;

export class PhotoroomError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export interface Credits {
  available: number;
  subscription: number;
}

function explain(status: number, body: string): PhotoroomError {
  if (status === 401 || status === 403) {
    return new PhotoroomError("Photoroom kaliti noto'g'ri yoki tarifingizda kiyib ko'rish yo'q", 503);
  }
  if (status === 402 || /credit/i.test(body)) {
    return new PhotoroomError("Rasmda kiyib ko'rish limiti tugadi. Keyinroq urinib ko'ring", 503);
  }
  if (status === 429) return new PhotoroomError("Hozir so'rovlar ko'p. Bir daqiqadan keyin urinib ko'ring", 429);
  if (status === 400) return new PhotoroomError("Rasmni qayta ishlab bo'lmadi. Boshqa, yorug'roq rasm tanlang", 400);
  return new PhotoroomError(`Photoroom xatosi (${status})`);
}

export async function getCredits(key = getApiKey("photoroom")): Promise<Credits | null> {
  if (!key) return null;
  const res = await fetch(`${BASE}/v1/account`, {
    headers: { "x-api-key": key },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw explain(res.status, await res.text().catch(() => ""));
  const data = (await res.json()) as { credits?: Credits };
  return data.credits ?? null;
}

// Loads a catalog image from public/ or from the admin uploads folder.
export async function readProductImage(imageUrl: string): Promise<Blob> {
  const ext = path.extname(imageUrl).toLowerCase();
  const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  let buf: Buffer | null = null;
  if (imageUrl.startsWith("/api/product-images/")) {
    buf = await readUploadedImage(imageUrl.slice("/api/product-images/".length));
  } else if (imageUrl.startsWith("/") && !imageUrl.includes("..")) {
    buf = await fs.readFile(path.join(process.cwd(), "public", imageUrl)).catch(() => null);
  }
  if (!buf) throw new PhotoroomError("Mahsulot rasmi topilmadi", 404);
  return new Blob([new Uint8Array(buf)], { type });
}

// Puts the garment on the shopper's own photo. Returns PNG bytes.
export async function photoTryOn(garment: Blob, person: Blob): Promise<ArrayBuffer> {
  const key = getApiKey("photoroom");
  if (!key) throw new PhotoroomError("Rasmda kiyib ko'rish hozircha yoqilmagan", 503);

  const form = new FormData();
  form.append("imageFile", garment, "garment.png");
  form.append("virtualModel.mode", "ai.auto");
  form.append("virtualModel.model.custom.imageFile", person, "person.jpg");
  form.append("virtualModel.scene.preset.name", "studio");
  form.append("virtualModel.pose", "standing");
  form.append("removeBackground", "false");
  form.append("referenceBox", "originalImage");

  let res: Response;
  try {
    res = await fetch(`${BASE}/v2/edit`, {
      method: "POST",
      headers: { "x-api-key": key },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PhotoroomError("Photoroom javob bermadi. Qayta urinib ko'ring", 504);
  }
  if (!res.ok) throw explain(res.status, await res.text().catch(() => ""));
  return res.arrayBuffer();
}
