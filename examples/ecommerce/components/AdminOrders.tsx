"use client";

import { useCallback, useEffect, useState } from "react";
import { ORDER_STATUSES, Order, OrderStatus, formatMoney } from "@/lib/orders";

const POLL_MS = 15_000;

const STATUS_STYLE: Record<OrderStatus, string> = {
  new: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  shipping: "bg-violet-100 text-violet-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-neutral-200 text-neutral-600",
};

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

  if (error && !orders) return <p className="text-sm text-red-600">{error}</p>;
  if (!orders) return <p className="text-sm text-neutral-500">Yuklanmoqda…</p>;

  const counts = new Map<string, number>();
  for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);
  const shown = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  return (
    <section>
      <div className="flex flex-wrap gap-2">
        {[{ id: "all" as const, label: "Hammasi" }, ...ORDER_STATUSES].map((s) => {
          const n = s.id === "all" ? orders.length : counts.get(s.id) ?? 0;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setFilter(s.id)}
              className={`text-sm px-3 py-1.5 rounded-full border transition-colors ${
                filter === s.id ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-300 hover:bg-neutral-50"
              }`}
            >
              {s.label} <span className="opacity-60">{n}</span>
            </button>
          );
        })}
      </div>

      {notice && <p className="mt-3 text-sm text-red-600">{notice}</p>}

      {shown.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">
          {orders.length === 0 ? "Hali buyurtma yo'q. Do'konda buyurtma berilsa, shu yerda paydo bo'ladi." : "Bu holatda buyurtma yo'q."}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {shown.map((o) => (
            <li key={o.id} className="bg-white border border-neutral-200 rounded-lg p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    #{o.number}{" "}
                    <span className={`ml-1 align-middle text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_STYLE[o.status]}`}>
                      {ORDER_STATUSES.find((s) => s.id === o.status)?.label}
                    </span>
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {new Date(o.createdAt).toLocaleString("uz-UZ", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                <label className="text-sm flex items-center gap-2">
                  <span className="text-neutral-500">Holat:</span>
                  <select
                    value={o.status}
                    disabled={savingId === o.id}
                    onChange={(e) => changeStatus(o, e.target.value as OrderStatus)}
                    className="border border-neutral-300 rounded-md px-2 py-1.5 bg-white disabled:opacity-50"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="text-sm">
                  <p className="font-medium">{o.customer.name}</p>
                  <a href={`tel:${o.customer.phone}`} className="text-blue-700 hover:underline">{o.customer.phone}</a>
                  {o.customer.address && <p className="mt-1 text-neutral-700 whitespace-pre-line">{o.customer.address}</p>}
                  {o.customer.comment && (
                    <p className="mt-2 text-neutral-600 bg-neutral-50 rounded px-2 py-1.5 whitespace-pre-line">
                      <span className="text-neutral-400">Izoh: </span>{o.customer.comment}
                    </p>
                  )}
                </div>
                <div>
                  <ul className="flex flex-col gap-2">
                    {o.items.map((i) => (
                      <li key={i.productId} className="flex items-center gap-3 text-sm">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={i.image} alt="" className="w-9 h-11 object-cover rounded bg-neutral-100 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{i.name}</span>
                        <span className="text-neutral-500 shrink-0">{i.qty} × {formatMoney(i.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="mt-3 pt-3 border-t border-neutral-200 text-sm flex flex-col gap-1">
                    <div className="flex justify-between"><dt className="text-neutral-500">Mahsulotlar</dt><dd>{formatMoney(o.subtotal)}</dd></div>
                    <div className="flex justify-between"><dt className="text-neutral-500">Yetkazib berish</dt><dd>{o.delivery === 0 ? "Bepul" : formatMoney(o.delivery)}</dd></div>
                    <div className="flex justify-between font-semibold"><dt>Jami</dt><dd>{formatMoney(o.total)}</dd></div>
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
