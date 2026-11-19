"use client";

import { useCallback, useEffect, useState } from "react";
import { ORDER_STATUSES, Order, OrderStatus, formatMoney } from "@/lib/orders";

const POLL_MS = 15_000;

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === "string") return data.error;
  } catch {
    // not JSON
  }
  return `Xatolik (${res.status})`;
}

// Loads orders and re-checks every 15 s, so new orders show up without a reload.
export function useAdminOrders(onUnauthorized: () => void) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) throw new Error(await readError(res));
      const data: { orders: Order[] } = await res.json();
      setOrders(data.orders);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Buyurtmalarni yuklab bo'lmadi");
    }
  }, [onUnauthorized]);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const newCount = orders?.filter((o) => o.status === "new").length ?? 0;
  return { orders, setOrders, error, reload: load, newCount };
}

// Browsers format the uz-UZ locale poorly ("2026 M11 19"), so spell it out.
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

function when(iso: string): string {
  const d = new Date(iso);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()}-${MONTHS[d.getMonth()]}${sameYear ? "" : ` ${d.getFullYear()}`}, ${time}`;
}

export function OrdersPanel({
  orders,
  error,
  onChanged,
  onUnauthorized,
}: {
  orders: Order[] | null;
  error: string | null;
  onChanged: (order: Order) => void;
  onUnauthorized: () => void;
}) {
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  async function changeStatus(order: Order, status: OrderStatus) {
    setSavingId(order.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) return onUnauthorized();
      if (!res.ok) return setNotice(await readError(res));
      const data: { order: Order } = await res.json();
      onChanged(data.order);
    } catch {
      setNotice("Server bilan bog'lanib bo'lmadi");
    } finally {
      setSavingId(null);
    }
  }

  if (error && !orders) return <p className="adm-note err">{error}</p>;
  if (!orders) return <p className="muted text-[14px]">Yuklanmoqda…</p>;

  const counts = new Map<string, number>();
  for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  const q = query.trim().toLowerCase();
  const shown = orders.filter(
    (o) =>
      (filter === "all" || o.status === filter) &&
      (!q ||
        String(o.number).includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.includes(q))
  );

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="adm-chips">
          {[{ id: "all" as const, label: "Hammasi" }, ...ORDER_STATUSES].map((s) => (
            <button key={s.id} type="button" onClick={() => setFilter(s.id)} className={filter === s.id ? "on" : ""}>
              {s.label}
              <span className="tnum">{s.id === "all" ? orders.length : counts.get(s.id) ?? 0}</span>
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Raqam, ism yoki telefon…"
          aria-label="Buyurtma qidirish"
          className="adm-input !mt-0 max-w-[260px] !py-2"
        />
      </div>

      {notice && <p className="adm-note err">{notice}</p>}

      {shown.length === 0 ? (
        <div className="adm-card mt-5 text-center py-12">
          <p className="display text-[26px]">{orders.length === 0 ? "Hali buyurtma yo'q" : "Hech narsa topilmadi"}</p>
          <p className="muted text-[14px] mt-2">
            {orders.length === 0
              ? "Do'konda buyurtma berilsa, shu yerda paydo bo'ladi."
              : "Filtr yoki qidiruvni o'zgartirib ko'ring."}
          </p>
        </div>
      ) : (
        <ul className="mt-5 flex flex-col gap-4">
          {shown.map((o) => (
            <li key={o.id} className={`adm-card !p-0 overflow-hidden ${o.status === "new" ? "ring-1 ring-[#e9c98f]" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[color:var(--line)] bg-[color:var(--paper)]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="display text-[24px] leading-none tnum">#{o.number}</span>
                  <span className={`adm-badge ${o.status}`}>{ORDER_STATUSES.find((s) => s.id === o.status)?.label}</span>
                  <span className="text-[13px] muted">{when(o.createdAt)}</span>
                </div>
                <select
                  value={o.status}
                  disabled={savingId === o.id}
                  onChange={(e) => changeStatus(o, e.target.value as OrderStatus)}
                  className="adm-input !mt-0 !w-auto !py-2 text-[13.5px] bg-white"
                  aria-label={`#${o.number} holati`}
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                <div className="text-[14px] flex flex-col gap-2">
                  <p className="text-[12px] uppercase tracking-[0.14em] muted">Mijoz</p>
                  <p className="font-medium text-[15px]">{o.customer.name}</p>
                  <a href={`tel:${o.customer.phone}`} className="inline-flex items-center gap-2 w-fit underline underline-offset-4 decoration-[color:var(--line)] hover:decoration-[color:var(--ink)] tnum">
                    📞 {o.customer.phone}
                  </a>
                  {o.customer.address && <p className="whitespace-pre-line">📍 {o.customer.address}</p>}
                  {o.customer.comment && (
                    <p className="whitespace-pre-line rounded-[10px] bg-[color:var(--sand)] px-3 py-2 text-[13.5px]">💬 {o.customer.comment}</p>
                  )}
                </div>
                <div>
                  <p className="text-[12px] uppercase tracking-[0.14em] muted">Mahsulotlar</p>
                  <div className="adm-rows">
                    {o.items.map((i) => (
                      <div key={i.productId} className="adm-row !py-2.5">
                        <div className="adm-thumb !w-[40px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={i.image} alt="" />
                        </div>
                        <span className="min-w-0 flex-1 text-[14px] truncate">{i.name}</span>
                        <span className="text-[13.5px] muted tnum shrink-0">{i.qty} × {formatMoney(i.price)}</span>
                      </div>
                    ))}
                  </div>
                  <dl className="mt-2 pt-3 border-t border-[color:var(--line)] text-[13.5px] flex flex-col gap-1">
                    <div className="flex justify-between"><dt className="muted">Mahsulotlar</dt><dd className="tnum">{formatMoney(o.subtotal)}</dd></div>
                    <div className="flex justify-between"><dt className="muted">Yetkazib berish</dt><dd className="tnum">{o.delivery === 0 ? "Bepul" : formatMoney(o.delivery)}</dd></div>
                    <div className="flex justify-between text-[16px] font-medium mt-1"><dt>Jami</dt><dd className="tnum">{formatMoney(o.total)}</dd></div>
                  </dl>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
