// Store settings shared by the admin panel (client) and the API (server).

export interface DeliverySettings {
  enabled: boolean;
  price: number; // $ per order
  freeFrom: number; // orders at or above this are free; 0 = never free
  days: string; // e.g. "1–3 kun"
  regions: string; // e.g. "O'zbekiston bo'ylab"
}

export const DEFAULT_DELIVERY: DeliverySettings = {
  enabled: true,
  price: 5,
  freeFrom: 100,
  days: "1–3 kun",
  regions: "O'zbekiston bo'ylab",
};

export const SETTINGS_LIMITS = {
  passwordMin: 8,
  passwordMax: 128,
  textMax: 80,
  moneyMax: 100_000,
  keyMax: 500,
} as const;

// What the admin sees about a secret key: never the key itself.
export interface KeyStatus {
  source: "admin" | "env" | null;
  last4: string | null;
}

// Credit levels that trigger a Telegram warning (see lib/credit-alerts.ts).
export interface AlertThresholds {
  decart: number; // credits; live try-on uses 2 per second
  photoroom: number; // credits; 1 per photo
}

export const DEFAULT_THRESHOLDS: AlertThresholds = { decart: 300, photoroom: 3 };

// 323 s -> "5 daq 23 s"
export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} s`;
  return s ? `${m} daq ${s} s` : `${m} daq`;
}

// Shared by the bag (client) and order creation (server) so totals always match.
export function deliveryFee(subtotal: number, d: DeliverySettings): number {
  if (!d.enabled || subtotal === 0) return 0;
  if (d.freeFrom > 0 && subtotal >= d.freeFrom) return 0;
  return d.price;
}

export function deliveryLine(d: DeliverySettings): string | null {
  if (!d.enabled) return null;
  if (d.freeFrom > 0) return `$${d.freeFrom} dan yuqori buyurtmalarga bepul yetkazib berish`;
  if (d.price === 0) return "Bepul yetkazib berish";
  return `Yetkazib berish — $${d.price}`;
}
