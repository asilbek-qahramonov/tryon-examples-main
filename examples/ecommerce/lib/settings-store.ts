// Server-only settings storage: data/settings.json (gitignored).
// Holds the admin password hash, API keys set from the admin panel, and
// delivery settings. Values set here take priority over .env.local.
// Never import this file from a "use client" component.
import { readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync } from "fs";
import path from "path";
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import {
  AlertThresholds,
  DEFAULT_DELIVERY,
  DEFAULT_THRESHOLDS,
  DeliverySettings,
  KeyStatus,
  SETTINGS_LIMITS,
} from "./settings";

const DATA_DIR = path.join(process.cwd(), "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

interface StoredSettings {
  passwordHash?: string; // "scrypt:<salt hex>:<hash hex>"
  decartApiKey?: string;
  openaiApiKey?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  photoroomApiKey?: string;
  delivery?: Partial<DeliverySettings>;
  alertThresholds?: Partial<AlertThresholds>;
  // Last credit level each service was reported at, so each alert is sent once.
  creditAlertState?: Partial<Record<keyof AlertThresholds, CreditLevel>>;
}

export type CreditLevel = "ok" | "low" | "empty";

export class ValidationError extends Error {}

// Read on every call: the file is tiny, and Next.js may load this module
// more than once in dev, so an in-memory cache could go stale.
function read(): StoredSettings {
  try {
    const parsed: unknown = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as StoredSettings) : {};
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw err;
  }
}

function write(next: StoredSettings): void {
  mkdirSync(DATA_DIR, { recursive: true });
  // Write to a temp file first, then rename: the real file is never half-written.
  const tmp = `${SETTINGS_FILE}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8");
  try {
    renameSync(tmp, SETTINGS_FILE);
  } catch (err) {
    try {
      unlinkSync(tmp);
    } catch {
      // ignore
    }
    throw err;
  }
}

function update(fn: (s: StoredSettings) => void): void {
  const s = read();
  fn(s);
  write(s);
}

// ---------- password ----------

export function getPasswordHash(): string | null {
  return read().passwordHash ?? null;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export function setPassword(password: string): void {
  if (password.length < SETTINGS_LIMITS.passwordMin) {
    throw new ValidationError(`Yangi parol kamida ${SETTINGS_LIMITS.passwordMin} belgi bo'lishi kerak`);
  }
  if (password.length > SETTINGS_LIMITS.passwordMax) {
    throw new ValidationError("Parol juda uzun");
  }
  update((s) => {
    s.passwordHash = hashPassword(password);
  });
}

// ---------- API keys ----------

export type KeyName = "decart" | "openai" | "telegram" | "photoroom";

const KEY_FIELD = {
  decart: "decartApiKey",
  openai: "openaiApiKey",
  telegram: "telegramBotToken",
  photoroom: "photoroomApiKey",
} as const;
const KEY_ENV = {
  decart: "DECART_API_KEY",
  openai: "OPENAI_API_KEY",
  telegram: "TELEGRAM_BOT_TOKEN",
  photoroom: "PHOTOROOM_API_KEY",
} as const;

export function getApiKey(name: KeyName): string | null {
  return read()[KEY_FIELD[name]] || process.env[KEY_ENV[name]] || null;
}

export function keyStatus(name: KeyName): KeyStatus {
  const own = read()[KEY_FIELD[name]];
  const env = process.env[KEY_ENV[name]];
  const key = own || env;
  return {
    source: own ? "admin" : env ? "env" : null,
    last4: key ? key.slice(-4) : null,
  };
}

// An empty value removes the admin-set key, falling back to .env.local.
export function setApiKey(name: KeyName, value: string): void {
  const key = value.trim();
  if (key.length > SETTINGS_LIMITS.keyMax || /\s/.test(key)) {
    throw new ValidationError("Kalit noto'g'ri ko'rinishda");
  }
  update((s) => {
    if (key) s[KEY_FIELD[name]] = key;
    else delete s[KEY_FIELD[name]];
  });
}

// ---------- Telegram chat ----------

export function getTelegramChatId(): string | null {
  return read().telegramChatId || process.env.TELEGRAM_CHAT_ID || null;
}

// A user/group id ("123456", "-100123…") or a channel "@name". Empty clears it.
export function setTelegramChatId(value: string): void {
  const id = value.trim();
  if (id && !/^(-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/.test(id)) {
    throw new ValidationError("Chat ID raqam (masalan 123456789) yoki @kanal_nomi bo'lishi kerak");
  }
  update((s) => {
    if (id) s.telegramChatId = id;
    else delete s.telegramChatId;
  });
}

// ---------- credit alerts ----------

export function getAlertThresholds(): AlertThresholds {
  return { ...DEFAULT_THRESHOLDS, ...read().alertThresholds };
}

export function setAlertThresholds(input: Record<string, unknown>): AlertThresholds {
  const whole = (v: unknown, label: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) throw new ValidationError(`${label}: 0 yoki undan katta butun son yozing`);
    return n;
  };
  const next: AlertThresholds = {
    decart: whole(input.decart, "Jonli kiyib ko'rish chegarasi"),
    photoroom: whole(input.photoroom, "Rasmli kiyib ko'rish chegarasi"),
  };
  update((s) => {
    s.alertThresholds = next;
  });
  return next;
}

export function getCreditAlertState(): Partial<Record<keyof AlertThresholds, CreditLevel>> {
  return read().creditAlertState ?? {};
}

export function setCreditAlertLevel(service: keyof AlertThresholds, level: CreditLevel): void {
  update((s) => {
    s.creditAlertState = { ...s.creditAlertState, [service]: level };
  });
}

// ---------- delivery ----------

export function getDelivery(): DeliverySettings {
  return { ...DEFAULT_DELIVERY, ...read().delivery };
}

function money(v: unknown, label: string): number {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > SETTINGS_LIMITS.moneyMax) {
    throw new ValidationError(`${label} 0 dan katta son bo'lishi kerak`);
  }
  return Math.round(n * 100) / 100;
}

function text(v: unknown, label: string): string {
  const s = String(v ?? "").trim();
  if (s.length > SETTINGS_LIMITS.textMax) {
    throw new ValidationError(`${label} ${SETTINGS_LIMITS.textMax} belgidan oshmasligi kerak`);
  }
  return s;
}

export function setDelivery(input: Record<string, unknown>): DeliverySettings {
  const delivery: DeliverySettings = {
    enabled: Boolean(input.enabled),
    price: money(input.price, "Yetkazib berish narxi"),
    freeFrom: money(input.freeFrom, "Bepul yetkazib berish chegarasi"),
    days: text(input.days, "Muddat"),
    regions: text(input.regions, "Hudud"),
  };
  update((s) => {
    s.delivery = delivery;
  });
  return delivery;
}
