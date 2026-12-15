"use client";

import { useState, useCallback, useRef } from "react";
import { createDecartClient, models } from "@decartai/sdk";

// Live try-on service: "ikawn" (iKawn Mirror) or "decart" (default).
export const PROVIDER = process.env.NEXT_PUBLIC_TRYON_PROVIDER === "ikawn" ? "ikawn" : "decart";

/** The part of a live session the try-on modal uses, whichever service runs it. */
export interface RealtimeClient {
  setImage: (blob: Blob, opts?: { prompt?: string; enhance?: boolean }) => Promise<unknown> | unknown;
  disconnect: () => void;
}

export type ConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "generating"
  | "reconnecting"
  | "disconnected"
  | "error";

interface ConnectOptions {
  apiKey: string;
  stream: MediaStream;
  prompt?: string;
  /** iKawn takes the garment when the session opens. */
  initialImage?: Blob | null;
  onRemoteStream: (stream: MediaStream) => void;
}

/* ---------- iKawn Mirror (hosted ES module SDK, no npm package) ---------- */
/* eslint-disable @typescript-eslint/no-explicit-any */
const IKAWN_SDK = "https://api.ikawn.com/sdk/mirror.js";
let ikawnSdk: Promise<any> | null = null;
const loadIkawn = () =>
  (ikawnSdk ??= (new Function("u", "return import(u)") as (u: string) => Promise<any>)(IKAWN_SDK));

function friendly(codeOrMsg: string): string {
  const m = codeOrMsg.toLowerCase();
  if (m.includes("credit")) return "Hisobda kredit qolmadi";
  if (m.includes("no_key")) return "IKAWN_API_KEY sozlanmagan";
  if (m.includes("rate") || m.includes("queue")) return "Xizmat band, birozdan keyin urinib koʻring";
  return "SI xizmatiga ulanib boʻlmadi";
}

export function useDecartRealtime() {
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const clientRef = useRef<RealtimeClient | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const connectIkawn = useCallback(async ({ stream, initialImage, onRemoteStream }: ConnectOptions) => {
    const abort = new AbortController();
    abortRef.current = abort;
    const sdk = await loadIkawn();
    const mirror = sdk.createMirrorClient({
      appId: "tryon-ecommerce",
      queue: true,
      sessionProvider: async ({ capability, queue }: { capability: string; queue: boolean }) => {
        const res = await fetch("/api/ikawn/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ capability, queue }),
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) throw Object.assign(new Error(json?.error?.code || json?.error?.message || "session failed"), {});
        return json;
      },
      onError: (err: any) => {
        console.error("iKawn error", err);
        setError(friendly(String(err?.code ?? err?.message ?? err)));
        setStatus("error");
      },
    });
    const live = await mirror.connect(stream, {
      capability: "tryon",
      ...(initialImage ? { referenceImage: initialImage } : {}),
      signal: abort.signal,
      onRemoteStream: (remote: MediaStream) => {
        onRemoteStream(remote);
        setStatus("connected");
      },
    });
    const client: RealtimeClient = {
      setImage: (blob) => live.set({ referenceImage: blob }),
      disconnect: () => {
        abort.abort();
        void Promise.resolve(live.stop?.() ?? live.disconnect?.()).catch(() => {});
      },
    };
    return client;
  }, []);

  const connect = useCallback(async (options: ConnectOptions) => {
    const { apiKey, stream, prompt, onRemoteStream } = options;
    setStatus("connecting");
    setError(null);

    try {
      if (PROVIDER === "ikawn") {
        const client = await connectIkawn(options);
        clientRef.current = client;
        return client;
      }

      const client = createDecartClient({ apiKey });
      const model = models.realtime("lucy-vton-latest");

      const rtClient = await client.realtime.connect(stream, {
        model,
        onRemoteStream,
        ...(prompt && {
          initialState: { prompt: { text: prompt, enhance: false } },
        }),
      });

      rtClient.on("connectionChange", (state) => {
        setStatus(state);
      });

      rtClient.on("error", (err) => {
        setError(err.message);
        setStatus("error");
      });

      clientRef.current = rtClient;
      return rtClient as RealtimeClient;
    } catch (err) {
      if (abortRef.current?.signal.aborted) return null;
      const msg = err instanceof Error ? err.message : "Connection failed";
      setError(PROVIDER === "ikawn" ? friendly(msg) : msg);
      setStatus("error");
      return null;
    }
  }, [connectIkawn]);

  const disconnect = useCallback(() => {
    abortRef.current?.abort();
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current = null;
    }
    setStatus("disconnected");
  }, []);

  return { status, error, connect, disconnect, clientRef };
}
