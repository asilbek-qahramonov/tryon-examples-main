// Server-only storage for the SnapFit service itself (not the demo shop):
// subscription plans shown on the landing page, applications left by stores,
// and the store accounts the superadmin creates from them.
// Files: data/plans.json, data/applications.json, data/accounts.json (gitignored).
import { readFileSync, writeFileSync, mkdirSync, renameSync, unlinkSync } from "fs";
import path from "path";
import { randomBytes, randomUUID } from "crypto";
import { hashPassword, verifyPasswordHash, ValidationError } from "./settings-store";

const DATA_DIR = path.join(process.cwd(), "data");

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path.join(DATA_DIR, file), "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw err;
  }
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(DATA_DIR, { recursive: true });
  const target = path.join(DATA_DIR, file);
  const tmp = `${target}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  try {
    renameSync(tmp, target);
  } catch (err) {
    try { unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ---------- plans ----------
export interface Plan {
  id: string;
  name: string;
  price: number; // so'm per month
  sessions: number; // live try-on sessions per month
  features: string[];
  highlight: boolean;
  active: boolean;
}

export const DEFAULT_PLANS: Plan[] = [
  { id: "start", name: "Start", price: 990000, sessions: 300, highlight: false, active: true,
    features: ["Onlayn doʻkon sayti va katalog", "Jonli SI kiyinish", "Admin panel", "Telegram buyurtma xabarlari"] },
  { id: "biznes", name: "Biznes", price: 2490000, sessions: 700, highlight: true, active: true,
    features: ["Start tarifidagi hammasi", "Rasmda kiyib koʻrish", "Kiyim rasmlarini avtomatik tozalash", "Ustuvor yordam"] },
  { id: "premium", name: "Premium", price: 3500000, sessions: 700, highlight: false, active: true,
    features: ["Biznes tarifidagi hammasi", "Doʻkon uchun aqlli ekran (oʻrnatib beramiz)", "Seanslar va sotuv analitikasi", "Shaxsiy menejer"] },
];

export function getPlans(): Plan[] {
  return readJson<Plan[]>("plans.json", DEFAULT_PLANS);
}

export function setPlans(input: unknown): Plan[] {
  if (!Array.isArray(input) || input.length === 0 || input.length > 8) throw new ValidationError("1 tadan 8 tagacha tarif boʻlishi kerak");
  const plans: Plan[] = input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = str(r.name, 40);
    if (!name) throw new ValidationError(`${i + 1}-tarifning nomi yoʻq`);
    const price = Math.round(Number(r.price));
    if (!Number.isFinite(price) || price < 0 || price > 1e10) throw new ValidationError(`${name}: narx notoʻgʻri`);
    const sessions = Math.round(Number(r.sessions));
    if (!Number.isFinite(sessions) || sessions < 0 || sessions > 1e7) throw new ValidationError(`${name}: seanslar soni notoʻgʻri`);
    const features = (Array.isArray(r.features) ? r.features : String(r.features ?? "").split("\n"))
      .map((f) => str(f, 120)).filter(Boolean).slice(0, 10);
    const id = str(r.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "") || `tarif-${i + 1}`;
    return { id, name, price, sessions, features, highlight: Boolean(r.highlight), active: r.active !== false };
  });
  writeJson("plans.json", plans);
  return plans;
}

// ---------- applications ----------
export type ApplicationStatus = "new" | "contacted" | "approved" | "rejected";
export interface Application {
  id: string;
  name: string;
  storeName: string;
  phone: string;
  city: string;
  planId: string;
  comment: string;
  status: ApplicationStatus;
  accountId?: string;
  createdAt: string;
}

export function getApplications(): Application[] {
  return readJson<Application[]>("applications.json", []);
}

export function addApplication(input: Record<string, unknown>): Application {
  const name = str(input.name, 80);
  const storeName = str(input.storeName, 80);
  const phone = str(input.phone, 30);
  if (name.length < 2) throw new ValidationError("Ismingizni kiriting");
  if (storeName.length < 2) throw new ValidationError("Doʻkon nomini kiriting");
  if (phone.replace(/\D/g, "").length < 9) throw new ValidationError("Telefon raqamini toʻliq kiriting");
  const plans = getPlans();
  const planId = plans.some((p) => p.id === input.planId) ? String(input.planId) : plans[0]?.id ?? "";
  const app: Application = {
    id: randomUUID().slice(0, 8), name, storeName, phone, city: str(input.city, 60), planId,
    comment: str(input.comment, 500), status: "new", createdAt: new Date().toISOString(),
  };
  const list = getApplications();
  if (list.filter((a) => a.phone === phone && Date.now() - Date.parse(a.createdAt) < 10 * 60_000).length >= 3) {
    throw new ValidationError("Bu raqamdan ariza allaqachon qabul qilingan");
  }
  writeJson("applications.json", [app, ...list].slice(0, 2000));
  return app;
}

export function setApplicationStatus(id: string, status: ApplicationStatus, accountId?: string): Application {
  const list = getApplications();
  const app = list.find((a) => a.id === id);
  if (!app) throw new ValidationError("Ariza topilmadi");
  app.status = status;
  if (accountId) app.accountId = accountId;
  writeJson("applications.json", list);
  return app;
}

// ---------- store accounts ----------
export interface Account {
  id: string;
  login: string;
  passwordHash: string;
  storeName: string;
  ownerName: string;
  phone: string;
  planId: string;
  status: "active" | "blocked";
  paidUntil: string; // YYYY-MM-DD
  applicationId?: string;
  createdAt: string;
}
export type PublicAccount = Omit<Account, "passwordHash">;

const strip = ({ passwordHash: _h, ...rest }: Account): PublicAccount => rest;

function allAccounts(): Account[] {
  return readJson<Account[]>("accounts.json", []);
}

export function listAccounts(): PublicAccount[] {
  return allAccounts().map(strip);
}

export function findAccount(id: string): Account | undefined {
  return allAccounts().find((a) => a.id === id);
}

export function generatePassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(10), (b) => abc[b % abc.length]).join("");
}

function plusMonth(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/** Creates a store login; returns the account and the one-time plain password. */
export function createAccount(input: Record<string, unknown>): { account: PublicAccount; password: string } {
  const login = str(input.login, 32).toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(login)) throw new ValidationError("Login 3–32 belgi: lotin harflari, raqam, . _ -");
  const list = allAccounts();
  if (list.some((a) => a.login === login)) throw new ValidationError("Bu login band");
  const password = str(input.password, 64) || generatePassword();
  if (password.length < 8) throw new ValidationError("Parol kamida 8 belgi boʻlsin");
  const account: Account = {
    id: randomUUID().slice(0, 8), login, passwordHash: hashPassword(password),
    storeName: str(input.storeName, 80) || login, ownerName: str(input.ownerName, 80), phone: str(input.phone, 30),
    planId: str(input.planId, 40) || getPlans()[0]?.id || "", status: "active",
    paidUntil: /^\d{4}-\d{2}-\d{2}$/.test(String(input.paidUntil)) ? String(input.paidUntil) : plusMonth(),
    applicationId: str(input.applicationId, 20) || undefined, createdAt: new Date().toISOString(),
  };
  writeJson("accounts.json", [account, ...list]);
  return { account: strip(account), password };
}

export function updateAccount(id: string, patch: Record<string, unknown>): { account: PublicAccount; password?: string } {
  const list = allAccounts();
  const a = list.find((x) => x.id === id);
  if (!a) throw new ValidationError("Hisob topilmadi");
  let password: string | undefined;
  if (patch.status === "active" || patch.status === "blocked") a.status = patch.status;
  if (typeof patch.planId === "string" && getPlans().some((p) => p.id === patch.planId)) a.planId = patch.planId;
  if (typeof patch.paidUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.paidUntil)) a.paidUntil = patch.paidUntil;
  if (typeof patch.storeName === "string" && patch.storeName.trim()) a.storeName = str(patch.storeName, 80);
  if (patch.resetPassword) {
    password = generatePassword();
    a.passwordHash = hashPassword(password);
  }
  writeJson("accounts.json", list);
  return { account: strip(a), password };
}

export function deleteAccount(id: string): void {
  writeJson("accounts.json", allAccounts().filter((a) => a.id !== id));
}

/** Store admin sign-in: returns the account when login, password and status are fine. */
export function verifyAccount(login: string, password: string): Account | null {
  const a = allAccounts().find((x) => x.login === login.trim().toLowerCase());
  if (!a || a.status !== "active") return null;
  return verifyPasswordHash(password, a.passwordHash) ? a : null;
}

export function setAccountPassword(id: string, password: string): void {
  const list = allAccounts();
  const a = list.find((x) => x.id === id);
  if (!a) throw new ValidationError("Hisob topilmadi");
  a.passwordHash = hashPassword(password);
  writeJson("accounts.json", list);
}
