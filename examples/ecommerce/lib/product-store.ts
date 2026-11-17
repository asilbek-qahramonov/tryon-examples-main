// Server-only product storage: data/products.json + data/uploads/*.
// Never import this file from a "use client" component.
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import {
  DEFAULT_PRODUCTS,
  PRODUCT_LIMITS,
  Product,
  ProductInput,
} from "./products";

const DATA_DIR = path.join(process.cwd(), "data");
const PRODUCTS_FILE = path.join(DATA_DIR, "products.json");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const UPLOAD_URL_PREFIX = "/api/product-images/";

// Uploaded file names are always <uuid>.<ext>, so anything else is rejected.
export const UPLOAD_NAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

export const IMAGE_CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

export class ValidationError extends Error {}
export class NotFoundError extends Error {}

// Serialize every write so two admin saves can't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

function isProduct(v: unknown): v is Product {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.image === "string" &&
    typeof p.prompt === "string" &&
    typeof p.price === "number" &&
    Number.isFinite(p.price)
  );
}

export async function readProducts(): Promise<Product[]> {
  let raw: string;
  try {
    raw = await fs.readFile(PRODUCTS_FILE, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return DEFAULT_PRODUCTS;
    }
    throw err;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("data/products.json must contain an array");
  }
  return parsed.filter(isProduct);
}

async function writeProducts(products: Product[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  // Write to a temp file first, then rename: the real file is never half-written.
  const tmp = `${PRODUCTS_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(products, null, 2), "utf8");
  try {
    await fs.rename(tmp, PRODUCTS_FILE);
  } catch (err) {
    await fs.unlink(tmp).catch(() => undefined);
    throw err;
  }
}

// ---------- validation ----------

export type ProductFields = Omit<ProductInput, "image">;

export function parseProductFields(form: FormData): ProductFields {
  const name = String(form.get("name") ?? "").trim();
  const prompt = String(form.get("prompt") ?? "").trim();
  const priceRaw = String(form.get("price") ?? "")
    .trim()
    .replace(",", ".");

  if (!name) throw new ValidationError("Mahsulot nomi bo'sh bo'lmasligi kerak");
  if (name.length > PRODUCT_LIMITS.nameMax) {
    throw new ValidationError(
      `Nom ${PRODUCT_LIMITS.nameMax} belgidan oshmasligi kerak`
    );
  }

  if (!/^\d+(\.\d{1,2})?$/.test(priceRaw)) {
    throw new ValidationError("Narx musbat son bo'lishi kerak (masalan 49 yoki 49.90)");
  }
  const price = Number(priceRaw);
  if (!Number.isFinite(price) || price > PRODUCT_LIMITS.priceMax) {
    throw new ValidationError("Narx noto'g'ri");
  }

  if (prompt.length < PRODUCT_LIMITS.promptMin) {
    throw new ValidationError(
      `Prompt kamida ${PRODUCT_LIMITS.promptMin} belgi bo'lishi kerak`
    );
  }
  if (prompt.length > PRODUCT_LIMITS.promptMax) {
    throw new ValidationError(
      `Prompt ${PRODUCT_LIMITS.promptMax} belgidan oshmasligi kerak`
    );
  }

  return { name, price, prompt };
}

// Detect the real format from the file's first bytes, not from its name.
function detectImageExt(buf: Buffer): "png" | "jpg" | "webp" | null {
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function readImageFile(
  value: FormDataEntryValue | null
): Promise<Buffer | null> {
  if (!value || typeof value === "string" || value.size === 0) return null;
  if (value.size > PRODUCT_LIMITS.imageMaxBytes) {
    throw new ValidationError("Rasm hajmi 5 MB dan oshmasligi kerak");
  }
  return Buffer.from(await value.arrayBuffer());
}

async function saveImage(buf: Buffer): Promise<string> {
  const ext = detectImageExt(buf);
  if (!ext) {
    throw new ValidationError("Faqat PNG, JPG yoki WEBP rasm yuklash mumkin");
  }
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${randomUUID()}.${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, fileName), buf);
  return UPLOAD_URL_PREFIX + fileName;
}

// Only deletes files this admin uploaded; built-in /products/* images are kept.
async function deleteUploadedImage(url: string): Promise<void> {
  if (!url.startsWith(UPLOAD_URL_PREFIX)) return;
  const fileName = url.slice(UPLOAD_URL_PREFIX.length);
  if (!UPLOAD_NAME_RE.test(fileName)) return;
  await fs.unlink(path.join(UPLOAD_DIR, fileName)).catch(() => undefined);
}

export async function readUploadedImage(fileName: string): Promise<Buffer | null> {
  if (!UPLOAD_NAME_RE.test(fileName)) return null;
  try {
    return await fs.readFile(path.join(UPLOAD_DIR, fileName));
  } catch {
    return null;
  }
}

// ---------- mutations ----------

export function createProduct(
  fields: ProductFields,
  image: Buffer
): Promise<Product> {
  return withLock(async () => {
    const products = await readProducts();
    const imageUrl = await saveImage(image);
    const product: Product = { id: randomUUID(), image: imageUrl, ...fields };
    try {
      await writeProducts([...products, product]);
    } catch (err) {
      await deleteUploadedImage(imageUrl);
      throw err;
    }
    return product;
  });
}

export function updateProduct(
  id: string,
  fields: ProductFields,
  image: Buffer | null
): Promise<Product> {
  return withLock(async () => {
    const products = await readProducts();
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) throw new NotFoundError("Mahsulot topilmadi");

    const old = products[index];
    const imageUrl = image ? await saveImage(image) : old.image;
    const updated: Product = { ...old, ...fields, image: imageUrl };
    const next = [...products];
    next[index] = updated;

    try {
      await writeProducts(next);
    } catch (err) {
      if (image) await deleteUploadedImage(imageUrl);
      throw err;
    }
    if (image) await deleteUploadedImage(old.image);
    return updated;
  });
}

export function deleteProduct(id: string): Promise<void> {
  return withLock(async () => {
    const products = await readProducts();
    const target = products.find((p) => p.id === id);
    if (!target) throw new NotFoundError("Mahsulot topilmadi");
    await writeProducts(products.filter((p) => p.id !== id));
    await deleteUploadedImage(target.image);
  });
}
