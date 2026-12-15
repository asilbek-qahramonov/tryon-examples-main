// iKawn API keys and which one is in use. The superadmin manages the list
// (data/ikawn-keys.json); until then IKAWN_API_KEYS / IKAWN_API_KEY from
// .env.local are used. The current index lives on globalThis so every route shares it.
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import path from "path";

const FILE = path.join(process.cwd(), "data", "ikawn-keys.json");
const envKeys = () =>
  (process.env.IKAWN_API_KEYS || process.env.IKAWN_API_KEY || "").split(/[,\s]+/).map((k) => k.trim()).filter(Boolean);

export function getIkawnKeys(): string[] {
  try {
    const list = JSON.parse(readFileSync(FILE, "utf8"));
    if (Array.isArray(list) && list.length) return list.filter((k) => typeof k === "string" && k);
  } catch {
    // no file yet: fall back to .env.local
  }
  return envKeys();
}

export function setIkawnKeys(keys: string[]): void {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify([...new Set(keys.map((k) => k.trim()).filter(Boolean))], null, 2), "utf8");
}

/** Checks a key against iKawn before it is saved; returns the seconds it has left. */
export async function checkIkawnKey(key: string): Promise<number> {
  const r = await fetch("https://api.ikawn.com/v1/usage", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
  if (!r.ok) throw new Error("iKawn bu kalitni qabul qilmadi");
  const j = await r.json().catch(() => ({}));
  return Number(j.available_seconds ?? 0);
}

const g = globalThis as unknown as { __ikawnKey?: number };
export const getCurrentKey = () => g.__ikawnKey ?? 0;
export const setCurrentKey = (i: number) => {
  g.__ikawnKey = i;
};

export interface KeyUsage {
  n: number;
  key: string; // masked
  ok: boolean;
  granted: number;
  used: number;
  available: number;
  activeSessions: number;
  inUse: boolean;
  error?: string;
}

/** Balance of every key, keys masked to their last 4 characters. */
export async function keyUsage(): Promise<KeyUsage[]> {
  const current = getCurrentKey();
  return Promise.all(
    getIkawnKeys().map(async (k, i): Promise<KeyUsage> => {
      const base = { n: i + 1, key: `…${k.slice(-4)}`, inUse: i === current };
      try {
        const r = await fetch("https://api.ikawn.com/v1/usage", { headers: { Authorization: `Bearer ${k}` }, cache: "no-store" });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return { ...base, ok: false, granted: 0, used: 0, available: 0, activeSessions: 0, error: j?.error?.code || `HTTP ${r.status}` };
        return {
          ...base,
          ok: true,
          granted: Number(j.granted_seconds ?? 0),
          used: Number(j.used_seconds ?? 0),
          available: Number(j.available_seconds ?? 0),
          activeSessions: Number(j.active_sessions ?? 0),
        };
      } catch {
        return { ...base, ok: false, granted: 0, used: 0, available: 0, activeSessions: 0, error: "tarmoq xatosi" };
      }
    })
  );
}
