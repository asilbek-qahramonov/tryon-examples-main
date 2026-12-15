"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDuration } from "@/lib/settings";

interface KeyRow {
  n: number;
  key: string;
  ok: boolean;
  granted: number;
  used: number;
  available: number;
  activeSessions: number;
  inUse: boolean;
  error?: string;
}
interface Usage {
  keys: KeyRow[];
  totalAvailable: number;
  totalGranted: number;
  totalUsed: number;
  checkedAt: string;
}

/** Remaining live try-on time on every iKawn key, refreshed every 30 s. */
export function IkawnUsagePanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [data, setData] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ikawn-usage", { cache: "no-store" });
      if (res.status === 401) return onUnauthorized();
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Yuklab bo'lmadi");
      setData(body);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yuklab bo'lmadi");
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const total = data?.totalAvailable ?? 0;
  const low = data !== null && total < 120;

  return (
    <section className="adm-card max-w-3xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2>Jonli kiyib ko&apos;rish kalitlari (iKawn)</h2>
          <p className="text-[13px] muted mt-1">Har bir kalitda qolgan vaqt. Biri tugasa, keyingisi avtomatik ishlaydi.</p>
        </div>
        <button type="button" className="adm-btn ghost shrink-0" onClick={() => void load()} disabled={loading}>
          {loading ? "…" : "Yangilash"}
        </button>
      </div>

      {error && <p className="adm-note err mt-4">{error}</p>}

      {data && (
        <>
          <div className="mt-4 rounded-[12px] bg-[color:var(--paper)] border border-[color:var(--line)] px-4 py-3">
            <div className="flex items-baseline justify-between text-[13.5px]">
              <span>Jami qolgan vaqt</span>
              <b className="text-[22px] font-medium tnum" style={{ color: low ? "#c0392b" : undefined }}>{formatDuration(total)}</b>
            </div>
            <p className="text-[12.5px] muted mt-1 tnum">
              {data.keys.length} ta kalit · ishlatilgan {formatDuration(data.totalUsed)} / {formatDuration(data.totalGranted)}
              {low && " · vaqt kam qoldi, yangi kalit qo'shing"}
            </p>
          </div>

          <ul className="mt-3 grid gap-2">
            {data.keys.map((k) => {
              const pct = k.granted > 0 ? Math.max(0, Math.min(100, Math.round((k.available / k.granted) * 100))) : 0;
              const empty = k.ok && k.available <= 0;
              return (
                <li
                  key={k.n}
                  className="rounded-[12px] border px-4 py-3"
                  style={{ borderColor: k.inUse ? "var(--ink)" : "var(--line)" }}
                >
                  <div className="flex items-center justify-between text-[13.5px] gap-3">
                    <span>
                      Kalit #{k.n} <span className="muted">{k.key}</span>
                      {k.inUse && <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-[color:var(--ink)] text-white">ishlatilmoqda</span>}
                    </span>
                    <b className="font-medium tnum" style={{ color: !k.ok ? "#c0392b" : undefined }}>
                      {!k.ok ? `xato: ${k.error}` : empty ? "tugagan" : formatDuration(k.available)}
                    </b>
                  </div>
                  {k.ok && (
                    <div className="mt-2 h-2 rounded-full bg-[color:var(--sand)] overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct < 20 ? "#c0392b" : "var(--ink)" }} />
                    </div>
                  )}
                  {k.ok && k.activeSessions > 0 && <p className="text-[12px] muted mt-1">Hozir {k.activeSessions} ta seans ochiq</p>}
                </li>
              );
            })}
          </ul>
          <p className="text-[11.5px] muted mt-3">Tekshirildi: {new Date(data.checkedAt).toLocaleTimeString("uz-UZ")} · 1 soniya ≈ $0.008</p>
        </>
      )}
    </section>
  );
}

/** Total remaining iKawn seconds (null until loaded or when unavailable), refreshed every 60 s. */
export function useIkawnTotal(): number | null {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/admin/ikawn-usage", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && setTotal(d ? d.totalAvailable : null))
        .catch(() => undefined);
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return total;
}
