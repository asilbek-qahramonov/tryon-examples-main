// Server-only admin session helpers. The admin password lives in
// ADMIN_PASSWORD (.env.local); the browser only gets an HMAC of it.
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE = "admin_session";
const SESSION_MAX_AGE = 60 * 60 * 8; // 8 hours

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function sessionToken(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHmac("sha256", password)
    .update("tryon-admin-session-v1")
    .digest("hex");
}

export function isAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export function checkPassword(candidate: string): boolean {
  const real = process.env.ADMIN_PASSWORD;
  if (!real) return false;
  // Hash both so the comparison is constant-length and constant-time.
  return safeEqual(sha256(candidate), sha256(real));
}

export function isAuthenticated(req: NextRequest): boolean {
  const expected = sessionToken();
  const actual = req.cookies.get(ADMIN_COOKIE)?.value;
  return Boolean(expected && actual && safeEqual(actual, expected));
}

export function setSessionCookie(req: NextRequest, res: NextResponse): void {
  const token = sessionToken();
  if (!token) return;
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
}

export function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: "Avval admin sifatida kiring" },
    { status: 401 }
  );
}
