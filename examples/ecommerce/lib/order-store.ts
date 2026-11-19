// Server-only order storage: data/orders.json (gitignored).
// Never import this file from a "use client" component.
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { readProducts } from "./product-store";
import { getDelivery } from "./settings-store";
import { deliveryFee } from "./settings";
import {
  Customer,
  ORDER_LIMITS,
  ORDER_STATUSES,
  Order,
  OrderItem,
  OrderStatus,
  normalizePhone,
} from "./orders";

const DATA_DIR = path.join(process.cwd(), "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");
const FIRST_NUMBER = 1001;

export class ValidationError extends Error {}
export class NotFoundError extends Error {}

// Serialize every write so two orders placed at once both get saved.
let queue: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export async function readOrders(): Promise<Order[]> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(ORDERS_FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function writeOrders(orders: Order[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  // Write to a temp file first, then rename: the real file is never half-written.
  const tmp = `${ORDERS_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(orders, null, 2), "utf8");
  try {
    await fs.rename(tmp, ORDERS_FILE);
  } catch (err) {
    await fs.unlink(tmp).catch(() => undefined);
    throw err;
  }
}

const round = (n: number) => Math.round(n * 100) / 100;

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function parseCustomer(raw: unknown, needsAddress: boolean): Customer {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const name = text(c.name);
  const phone = normalizePhone(text(c.phone));
  const address = text(c.address);
  const comment = text(c.comment);

  if (name.length < ORDER_LIMITS.nameMin || name.length > ORDER_LIMITS.nameMax) {
    throw new ValidationError("Ismingizni yozing");
  }
  if (!phone) throw new ValidationError("Telefon raqamini to'g'ri yozing, masalan +998 90 123 45 67");
  if (needsAddress && !address) throw new ValidationError("Yetkazib berish manzilini yozing");
  if (address.length > ORDER_LIMITS.addressMax) throw new ValidationError("Manzil juda uzun");
  if (comment.length > ORDER_LIMITS.commentMax) throw new ValidationError("Izoh juda uzun");
  return { name, phone, address, comment };
}

// Prices and names come from the catalog, never from the browser.
export function createOrder(body: unknown): Promise<Order> {
  return withLock(async () => {
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const delivery = getDelivery();
    const customer = parseCustomer(b.customer, delivery.enabled);

    const rawItems = Array.isArray(b.items) ? b.items : [];
    if (rawItems.length === 0) throw new ValidationError("Savat bo'sh");
    if (rawItems.length > ORDER_LIMITS.maxLines) throw new ValidationError("Savatda mahsulot juda ko'p");

    const catalog = new Map((await readProducts()).map((p) => [p.id, p]));
    const qtyById = new Map<string, number>();
    for (const raw of rawItems) {
      const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const id = text(r.productId);
      const qty = Number(r.qty);
      if (!catalog.has(id)) throw new ValidationError("Savatdagi mahsulotlardan biri endi sotuvda yo'q. Savatni yangilang");
      if (!Number.isInteger(qty) || qty < 1 || qty > ORDER_LIMITS.maxQty) throw new ValidationError("Mahsulot soni noto'g'ri");
      qtyById.set(id, Math.min(ORDER_LIMITS.maxQty, (qtyById.get(id) ?? 0) + qty));
    }

    const items: OrderItem[] = [...qtyById].map(([id, qty]) => {
      const p = catalog.get(id)!;
      return { productId: id, name: p.name, image: p.image, price: p.price, qty };
    });
    const subtotal = round(items.reduce((n, i) => n + i.price * i.qty, 0));
    const fee = deliveryFee(subtotal, delivery);

    const orders = await readOrders();
    const number = orders.reduce((max, o) => Math.max(max, o.number), FIRST_NUMBER - 1) + 1;
    const order: Order = {
      id: randomUUID(),
      number,
      createdAt: new Date().toISOString(),
      status: "new",
      customer,
      items,
      subtotal,
      delivery: fee,
      total: round(subtotal + fee),
    };
    await writeOrders([...orders, order]);
    return order;
  });
}

export function setOrderStatus(id: string, status: unknown): Promise<Order> {
  return withLock(async () => {
    if (!ORDER_STATUSES.some((s) => s.id === status)) throw new ValidationError("Holat noto'g'ri");
    const orders = await readOrders();
    const index = orders.findIndex((o) => o.id === id);
    if (index === -1) throw new NotFoundError("Buyurtma topilmadi");
    const updated = { ...orders[index], status: status as OrderStatus };
    const next = [...orders];
    next[index] = updated;
    await writeOrders(next);
    return updated;
  });
}
