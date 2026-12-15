import { NextResponse } from "next/server";

// Creates an iKawn Mirror live try-on session with a server-side key. The
// browser SDK calls this through its sessionProvider; keys never leave the
// server and the scoped session response is not cached.
//
// Several keys can be listed (IKAWN_API_KEYS, comma separated, or the single
// IKAWN_API_KEY). When a key runs out of credits or is rejected, the next one
// is tried and remembered, so new sessions keep working.

const keys = (process.env.IKAWN_API_KEYS || process.env.IKAWN_API_KEY || "")
  .split(/[,\s]+/)
  .map((k) => k.trim())
  .filter(Boolean);
let current = 0; // index of the last key that worked

// Statuses that mean "this key cannot open sessions": move on to the next key.
const SKIP = new Set([401, 402, 403]);

export async function POST(req: Request) {
  if (keys.length === 0) {
    return NextResponse.json({ error: { code: "no_key", message: "IKAWN_API_KEYS is not set" } }, { status: 500 });
  }

  let body: { capability?: string; queue?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    // empty body: defaults below
  }
  const payload = JSON.stringify({ capability: body.capability ?? "tryon", queue: body.queue ?? true });

  let last: { status: number; json: unknown } | null = null;
  for (let n = 0; n < keys.length; n++) {
    const i = (current + n) % keys.length;
    const res = await fetch("https://api.ikawn.com/v1/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${keys[i]}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `snapfit-${crypto.randomUUID()}`,
      },
      body: payload,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      if (i !== current) console.info(`iKawn: switched to key #${i + 1} of ${keys.length}`);
      current = i;
      return NextResponse.json(json, { status: res.status, headers: { "Cache-Control": "no-store" } });
    }
    console.error(`iKawn key #${i + 1} failed:`, res.status, JSON.stringify(json).slice(0, 200));
    last = { status: res.status, json };
    if (!SKIP.has(res.status)) break; // busy / rate limit / server error: not the key's fault
  }
  return NextResponse.json(last?.json ?? {}, { status: last?.status ?? 502, headers: { "Cache-Control": "no-store" } });
}

// Remaining seconds per key (keys masked), for checking the balance before a demo.
export async function GET() {
  const rows = await Promise.all(
    keys.map(async (k, i) => {
      try {
        const r = await fetch("https://api.ikawn.com/v1/usage", { headers: { Authorization: `Bearer ${k}` }, cache: "no-store" });
        const j = await r.json();
        return { key: `#${i + 1} …${k.slice(-4)}`, ok: r.ok, available_seconds: Number(j.available_seconds ?? 0), active: i === current };
      } catch {
        return { key: `#${i + 1} …${k.slice(-4)}`, ok: false, available_seconds: 0, active: i === current };
      }
    })
  );
  const total = rows.reduce((s, r) => s + (r.ok ? r.available_seconds : 0), 0);
  return NextResponse.json({ total_available_seconds: total, keys: rows }, { headers: { "Cache-Control": "no-store" } });
}
