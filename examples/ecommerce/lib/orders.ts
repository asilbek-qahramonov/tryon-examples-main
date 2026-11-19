// Order types shared by the checkout (client), the admin panel and the API.

export const ORDER_STATUSES = [
  { id: "new", label: "Yangi" },
  { id: "confirmed", label: "Tasdiqlandi" },
  { id: "shipping", label: "Yetkazilmoqda" },
  { id: "delivered", label: "Yetkazildi" },
  { id: "cancelled", label: "Bekor qilindi" },
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number]["id"];

export function statusLabel(id: OrderStatus): string {
  return ORDER_STATUSES.find((s) => s.id === id)?.label ?? id;
}

export interface OrderItem {
  productId: string;
  name: string;
  image: string;
  price: number; // price per item when the order was placed
  qty: number;
}

export interface Customer {
  name: string;
  phone: string;
  address: string;
  comment: string;
}

export interface Order {
  id: string;
  number: number; // short, human-friendly: #1001, #1002…
  createdAt: string; // ISO
  status: OrderStatus;
  customer: Customer;
  items: OrderItem[];
  subtotal: number;
  delivery: number;
  total: number;
}

export const ORDER_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  addressMax: 200,
  commentMax: 500,
  maxLines: 30,
  maxQty: 99,
} as const;

// Accepts +998 90 123 45 67, 90-123-45-67, (90) 1234567 …: 7–15 digits.
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return (trimmed.startsWith("+") ? "+" : "") + digits;
}

export const formatMoney = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
