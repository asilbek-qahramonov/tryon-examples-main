// Server-only: remaining Decart credits for the live try-on.
// Docs: GET /v1/credits with x-api-key (server key only; client tokens get 403).
// Pricing: $1 = 100 credits; lucy-vton realtime uses 2 credits per second.
import { getApiKey } from "./settings-store";

const BASE = "https://api.decart.ai";

export interface DecartCredits {
  credits: number;
  /** Seconds of live try-on those credits buy at the standard speed. */
  seconds: number;
}

export const LIVE_CREDITS_PER_SECOND = 2;

export async function getDecartCredits(key = getApiKey("decart")): Promise<DecartCredits | null> {
  if (!key) return null;
  const res = await fetch(`${BASE}/v1/credits`, {
    headers: { "x-api-key": key },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Decart credits: HTTP ${res.status}`);
  const data = (await res.json()) as { credits?: number };
  const credits = typeof data.credits === "number" ? data.credits : 0;
  return { credits, seconds: Math.floor(credits / LIVE_CREDITS_PER_SECOND) };
}
