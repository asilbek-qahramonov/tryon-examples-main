// Server-only session helpers for the two panels.
//
// Store admin (/admin): either the legacy owner password (a hash in
// data/settings.json, or ADMIN_PASSWORD from .env.local) or a store account
// the superadmin created (data/accounts.json). The browser only gets an HMAC
// keyed by the password hash, so changing a password signs that login out
// everywhere else.
//
// Superadmin (/superadmin): SUPERADMIN_LOGIN + SUPERADMIN_PASSWORD from
// .env.local. Manages plans, applications, store accounts, API keys and bots.
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPasswordHash, verifyPasswordHash } from "./settings-store";
import { findAccount } from "./saas-store";

export const ADMIN_COOKIE = "admin_session";
export const SUPERADMIN_COOKIE = "sa_session";
const SESSION_MAX_AGE = 60 * 60 * 8; // 8 hours

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const hmac = (secret: string, label: string) => createHmac("sha256", secret).update(label).digest("hex");

// ---------- store admin ----------

function ownerToken(): string | null {
  const secret = getPasswordHash() ?? process.env.ADMIN_PASSWORD;
  if (!secret) return null;
  return hmac(secret, "tryon-admin-session-v1");
}

function accountToken(id: string): string | null {
  const a = findAccount(id);
  if (!a || a.status !== "active") return null;
  return `a.${id}.${hmac(a.passwordHash, `snapfit-store-v1:${id}`)}`;
}

export function isAdminConfigured(): boolean {
  return Boolean(getPasswordHash() || process.env.ADMIN_PASSWORD);
}

/** The legacy owner password. */
export function checkPassword(candidate: string): boolean {
  const hash = getPasswordHash();
  if (hash) return verifyPasswordHash(candidate, hash);
  const real = process.env.ADMIN_PASSWORD;
  if (!real) return false;
  // Hash both so the comparison is constant-length and constant-time.
  return safeEqual(sha256(candidate), sha256(real));
}

export type AdminIdentity =
  | { kind: "owner" }
  | { kind: "account"; accountId: string }
  | { kind: "superadmin" };

/** Who is signed in to the store admin panel, if anyone. */
export function adminIdentity(req: NextRequest): AdminIdentity | null {
  const actual = req.cookies.get(ADMIN_COOKIE)?.value;
  if (actual) {
    if (actual.startsWith("a.")) {
      const id = actual.split(".")[1] ?? "";
      const expected = accountToken(id);
      if (expected && safeEqual(actual, expected)) return { kind: "account", accountId: id };
    } else {
      const expected = ownerToken();
      if (expected && safeEqual(actual, expected)) return { kind: "owner" };
    }
  }
  if (isSuperadmin(req)) return { kind: "superadmin" };
  return null;
}

export function isAuthenticated(req: NextRequest): boolean {
  return adminIdentity(req) !== null;
}

const cookieOpts = (req: NextRequest) => ({
  httpOnly: true,
  sameSite: "strict" as const,
  secure: req.nextUrl.protocol === "https:",
  path: "/",
  maxAge: SESSION_MAX_AGE,
});

/** Signs the browser in as the owner, or as a store account when accountId is given. */
export function setSessionCookie(req: NextRequest, res: NextResponse, accountId?: string): void {
  const token = accountId ? accountToken(accountId) : ownerToken();
  if (!token) return;
  res.cookies.set(ADMIN_COOKIE, token, cookieOpts(req));
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Avval admin sifatida kiring" }, { status: 401 });
}

// ---------- superadmin ----------

function superToken(): string | null {
  const login = process.env.SUPERADMIN_LOGIN;
  const password = process.env.SUPERADMIN_PASSWORD;
  if (!login || !password) return null;
  return hmac(password, `snapfit-superadmin-v1:${login}`);
}

export function isSuperadminConfigured(): boolean {
  return Boolean(process.env.SUPERADMIN_LOGIN && process.env.SUPERADMIN_PASSWORD);
}

export function checkSuperadmin(login: string, password: string): boolean {
  const realLogin = process.env.SUPERADMIN_LOGIN ?? "";
  const realPassword = process.env.SUPERADMIN_PASSWORD ?? "";
  if (!realLogin || !realPassword) return false;
  return safeEqual(sha256(login.trim()), sha256(realLogin)) && safeEqual(sha256(password), sha256(realPassword));
}

export function isSuperadmin(req: NextRequest): boolean {
  const expected = superToken();
  const actual = req.cookies.get(SUPERADMIN_COOKIE)?.value;
  return Boolean(expected && actual && safeEqual(actual, expected));
}

export function setSuperadminCookie(req: NextRequest, res: NextResponse): void {
  const token = superToken();
  if (token) res.cookies.set(SUPERADMIN_COOKIE, token, cookieOpts(req));
}

export function clearSuperadminCookie(res: NextResponse): void {
  res.cookies.set(SUPERADMIN_COOKIE, "", { path: "/", maxAge: 0 });
}

export function superUnauthorized(): NextResponse {
  return NextResponse.json({ error: "Avval superadmin sifatida kiring" }, { status: 401 });
}
