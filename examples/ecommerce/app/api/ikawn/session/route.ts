import { NextResponse } from "next/server";
import { getCurrentKey, getIkawnKeys, setCurrentKey } from "@/lib/ikawn-keys";

// Creates an iKawn Mirror live try-on session with a server-side key. The
// browser SDK calls this through its sessionProvider; keys never leave the
// server and the scoped session response is not cached.
//
// When a key runs out of credits or is rejected, the next one is tried and
// remembered, so new sessions keep working. Balances are shown in the admin
// panel (/api/admin/ikawn-usage).

// Statuses that mean "this key cannot open sessions": move on to the next key.
const SKIP = new Set([401, 402, 403]);

export async function POST(req: Request) {
  const ikawnKeys = getIkawnKeys();
  if (ikawnKeys.length === 0) {
    return NextResponse.json({ error: { code: "no_key", message: "IKAWN_API_KEYS is not set" } }, { status: 500 });
  }

  let body: { capability?: string; queue?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    // empty body: defaults below
  }
  const payload = JSON.stringify({ capability: body.capability ?? "tryon", queue: body.queue ?? true });

  const start = getCurrentKey() % Math.max(1, ikawnKeys.length);
  let last: { status: number; json: unknown } | null = null;
  for (let n = 0; n < ikawnKeys.length; n++) {
    const i = (start + n) % ikawnKeys.length;
    const res = await fetch("https://api.ikawn.com/v1/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ikawnKeys[i]}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `snapfit-${crypto.randomUUID()}`,
      },
      body: payload,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      if (i !== start) console.info(`iKawn: switched to key #${i + 1} of ${ikawnKeys.length}`);
      setCurrentKey(i);
      return NextResponse.json(json, { status: res.status, headers: { "Cache-Control": "no-store" } });
    }
    console.error(`iKawn key #${i + 1} failed:`, res.status, JSON.stringify(json).slice(0, 200));
    last = { status: res.status, json };
    if (!SKIP.has(res.status)) break; // busy / rate limit / server error: not the key's fault
  }
  return NextResponse.json(last?.json ?? {}, { status: last?.status ?? 502, headers: { "Cache-Control": "no-store" } });
}
