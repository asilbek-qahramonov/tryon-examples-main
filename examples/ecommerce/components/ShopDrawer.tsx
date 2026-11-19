"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import { Product } from "@/lib/products";
import { DeliverySettings, deliveryFee } from "@/lib/settings";
import { ORDER_LIMITS, Order, formatMoney, normalizePhone } from "@/lib/orders";

export type DrawerView = "liked" | "bag";
export type Cart = Record<string, number>; // product id -> quantity

interface ShopDrawerProps {
  view: DrawerView;
  products: Product[];
  liked: Set<string>;
  cart: Cart;
  delivery: DeliverySettings;
  onView: (view: DrawerView) => void;
  onClose: () => void;
  onToggleLike: (id: string) => void;
  onAdd: (product: Product) => void;
  onSetQty: (id: string, qty: number) => void;
  onTryOn: (product: Product) => void;
  onOrdered: () => void;
}

type BagStep = "cart" | "checkout" | "done";

// The shopper's contact details are remembered in this browser for next time.
const CUSTOMER_KEY = "shop.customer.v1";
const EMPTY_CUSTOMER = { name: "", phone: "", address: "", comment: "" };

function loadCustomer(): typeof EMPTY_CUSTOMER {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOMER_KEY) ?? "null");
    if (raw && typeof raw === "object") {
      return {
        name: typeof raw.name === "string" ? raw.name : "",
        phone: typeof raw.phone === "string" ? raw.phone : "",
        address: typeof raw.address === "string" ? raw.address : "",
        comment: "",
      };
    }
  } catch {
    // storage blocked
  }
  return EMPTY_CUSTOMER;
}

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function ShopDrawer({
  view,
  products,
  liked,
  cart,
  delivery,
  onView,
  onClose,
  onToggleLike,
  onAdd,
  onSetQty,
  onTryOn,
  onOrdered,
}: ShopDrawerProps) {
  const [step, setStep] = useState<BagStep>("cart");
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [sending, setSending] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Pick<Order, "number" | "total"> | null>(null);

  useEffect(() => {
    setCustomer(loadCustomer());
  }, []);
  // Close on Escape; keep the page behind from scrolling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const byId = new Map(products.map((p) => [p.id, p]));
  const likedItems = [...liked].map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  const bagItems = Object.entries(cart)
    .map(([id, qty]) => ({ product: byId.get(id), qty }))
    .filter((x): x is { product: Product; qty: number } => Boolean(x.product) && x.qty > 0);

  const bagCount = bagItems.reduce((n, x) => n + x.qty, 0);
  const subtotal = bagItems.reduce((n, x) => n + x.product.price * x.qty, 0);
  const fee = deliveryFee(subtotal, delivery);
  const toFree = delivery.enabled && delivery.freeFrom > 0 ? delivery.freeFrom - subtotal : 0;

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    setOrderError(null);
    if (customer.name.trim().length < ORDER_LIMITS.nameMin) return setOrderError("Ismingizni yozing");
    if (!normalizePhone(customer.phone)) return setOrderError("Telefon raqamini to'g'ri yozing, masalan +998 90 123 45 67");
    if (delivery.enabled && !customer.address.trim()) return setOrderError("Yetkazib berish manzilini yozing");

    setSending(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer,
          items: bagItems.map(({ product, qty }) => ({ productId: product.id, qty })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOrderError(typeof data.error === "string" ? data.error : "Buyurtma yuborilmadi. Qayta urinib ko'ring");
        return;
      }
      try {
        const { name, phone, address } = customer;
        localStorage.setItem(CUSTOMER_KEY, JSON.stringify({ name, phone, address }));
      } catch {
        // storage blocked
      }
      setPlaced(data.order);
      setStep("done");
      onOrdered();
    } catch {
      setOrderError("Internet bilan muammo. Qayta urinib ko'ring");
    } finally {
      setSending(false);
    }
  }

  const field = (key: keyof typeof EMPTY_CUSTOMER) => ({
    value: customer[key],
    onChange: (e: { target: { value: string } }) => setCustomer((c) => ({ ...c, [key]: e.target.value })),
  });

  return (
    <div className="drawer-back" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={view === "bag" ? "Savat" : "Sevimlilar"}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer-head">
          <div className="drawer-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={view === "bag"} className={view === "bag" ? "on" : ""} onClick={() => onView("bag")}>
              Savat <span className="tnum">{bagCount}</span>
            </button>
            <button type="button" role="tab" aria-selected={view === "liked"} className={view === "liked" ? "on" : ""} onClick={() => onView("liked")}>
              Sevimlilar <span className="tnum">{likedItems.length}</span>
            </button>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        {view === "bag" && step === "done" && placed ? (
          <div className="flex-1 grid place-items-center px-8 text-center">
            <div>
              <span className="mx-auto grid place-items-center w-14 h-14 rounded-full bg-[color:var(--ink)] text-[color:var(--paper)]" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              </span>
              <p className="display text-[30px] leading-tight mt-5">Rahmat!</p>
              <p className="mt-2 text-[15px]">
                Buyurtmangiz qabul qilindi: <b className="tnum">#{placed.number}</b>
              </p>
              <p className="mt-1 text-[14px] text-[color:var(--muted)]">
                Jami <span className="tnum">{formatMoney(placed.total)}</span>, yetkazib berilganda to&apos;lanadi.
                Tez orada siz bilan telefon orqali bog&apos;lanamiz.
              </p>
              <button type="button" className="sbtn sm mt-6" onClick={() => { setStep("cart"); setPlaced(null); onClose(); }}>
                Xaridni davom ettirish
              </button>
            </div>
          </div>
        ) : view === "bag" && step === "checkout" && bagItems.length > 0 ? (
          <form onSubmit={placeOrder} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <button type="button" className="text-[13px] text-[color:var(--muted)] hover:text-[color:var(--ink)]" onClick={() => { setStep("cart"); setOrderError(null); }}>
                ← Savatga qaytish
              </button>
              <h2 className="display text-[28px] leading-tight mt-3">Buyurtmani rasmiylashtirish</h2>

              <label className="co-label">
                Ismingiz
                <input className="co-input" autoComplete="name" maxLength={ORDER_LIMITS.nameMax} placeholder="Ism Familiya" {...field("name")} />
              </label>
              <label className="co-label">
                Telefon
                <input className="co-input" type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" {...field("phone")} />
              </label>
              {delivery.enabled && (
                <label className="co-label">
                  Yetkazib berish manzili
                  <textarea className="co-input resize-none" rows={2} autoComplete="street-address" maxLength={ORDER_LIMITS.addressMax} placeholder="Shahar, ko'cha, uy, xonadon" {...field("address")} />
                  {delivery.regions && <span className="text-[12px] text-[color:var(--muted)]">{delivery.regions}{delivery.days ? ` · ${delivery.days}` : ""}</span>}
                </label>
              )}
              <label className="co-label">
                Izoh <span className="text-[color:var(--muted)]">(ixtiyoriy)</span>
                <textarea className="co-input resize-none" rows={2} maxLength={ORDER_LIMITS.commentMax} placeholder="O'lcham, qo'ng'iroq qilish vaqti…" {...field("comment")} />
              </label>

              <div className="mt-5 rounded-[8px] bg-[color:var(--sand)] px-4 py-3 text-[13px] leading-[1.55]">
                <b>To&apos;lov:</b> yetkazib berilganda naqd yoki karta orqali.
              </div>
            </div>

            <footer className="drawer-foot">
              <dl className="flex flex-col gap-1.5 text-[14px]">
                <div className="flex justify-between"><dt className="text-[color:var(--muted)]">{bagCount} ta mahsulot</dt><dd className="tnum">{money(subtotal)}</dd></div>
                {delivery.enabled && (
                  <div className="flex justify-between"><dt className="text-[color:var(--muted)]">Yetkazib berish</dt><dd className="tnum">{fee === 0 ? "Bepul" : money(fee)}</dd></div>
                )}
                <div className="flex justify-between text-[17px] font-medium pt-2 mt-1 border-t border-[color:var(--line2)]">
                  <dt>Jami</dt>
                  <dd className="tnum">{money(subtotal + fee)}</dd>
                </div>
              </dl>
              {orderError && <p className="mt-3 text-[13px] text-[color:var(--accent)]" role="alert">{orderError}</p>}
              <button type="submit" className="sbtn w-full justify-center mt-4 disabled:opacity-60" disabled={sending}>
                {sending ? "Yuborilmoqda…" : "Buyurtmani tasdiqlash"}
              </button>
            </footer>
          </form>
        ) : view === "bag" ? (
          bagItems.length === 0 ? (
            <Empty title="Savatingiz bo'sh" text="Kiyimni avval kamerada kiyib ko'ring, yoqsa — savatga qo'shing." onClose={onClose} />
          ) : (
            <>
              <ul className="drawer-list">
                {bagItems.map(({ product, qty }) => (
                  <li key={product.id} className="drawer-item">
                    <Thumb product={product} />
                    <div className="min-w-0 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[15px] leading-snug break-words">{product.name}</h3>
                        <span className="tnum text-[15px] font-medium shrink-0">{money(product.price * qty)}</span>
                      </div>
                      <span className="tnum text-[13px] text-[color:var(--muted)] mt-0.5">{money(product.price)} / dona</span>
                      <div className="mt-auto pt-3 flex items-center justify-between gap-3">
                        <div className="qty" aria-label={`Soni: ${qty}`}>
                          <button type="button" onClick={() => onSetQty(product.id, qty - 1)} aria-label="Kamaytirish">−</button>
                          <span className="tnum">{qty}</span>
                          <button type="button" onClick={() => onSetQty(product.id, qty + 1)} aria-label="Ko'paytirish" disabled={qty >= 99}>+</button>
                        </div>
                        <button type="button" className="text-[13px] text-[color:var(--muted)] underline underline-offset-4 hover:text-[color:var(--ink)]" onClick={() => onSetQty(product.id, 0)}>
                          O&apos;chirish
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <footer className="drawer-foot">
                {toFree > 0 && (
                  <p className="text-[13px] text-[color:var(--muted)] mb-3">
                    Bepul yetkazib berishgacha yana <b className="tnum text-[color:var(--ink)]">{money(toFree)}</b>
                  </p>
                )}
                <dl className="flex flex-col gap-1.5 text-[14px]">
                  <div className="flex justify-between"><dt className="text-[color:var(--muted)]">Mahsulotlar</dt><dd className="tnum">{money(subtotal)}</dd></div>
                  {delivery.enabled && (
                    <div className="flex justify-between">
                      <dt className="text-[color:var(--muted)]">Yetkazib berish{delivery.days ? ` · ${delivery.days}` : ""}</dt>
                      <dd className="tnum">{fee === 0 ? "Bepul" : money(fee)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-[17px] font-medium pt-2 mt-1 border-t border-[color:var(--line2)]">
                    <dt>Jami</dt>
                    <dd className="tnum">{money(subtotal + fee)}</dd>
                  </div>
                </dl>
                <button type="button" className="sbtn w-full justify-center mt-4" onClick={() => setStep("checkout")}>
                  Buyurtma berish
                </button>
              </footer>
            </>
          )
        ) : likedItems.length === 0 ? (
          <Empty title="Sevimlilar ro'yxati bo'sh" text="Mahsulot rasmidagi yurakchani bosing — u shu yerda saqlanadi." onClose={onClose} />
        ) : (
          <ul className="drawer-list">
            {likedItems.map((product) => (
              <li key={product.id} className="drawer-item">
                <Thumb product={product} />
                <div className="min-w-0 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[15px] leading-snug break-words">{product.name}</h3>
                    <span className="tnum text-[15px] font-medium shrink-0">{money(product.price)}</span>
                  </div>
                  <div className="mt-auto pt-3 flex flex-wrap items-center gap-2">
                    <button type="button" className="sbtn sm" onClick={() => onAdd(product)}>
                      {cart[product.id] ? `Savatda (${cart[product.id]}) · yana` : "Savatga"}
                    </button>
                    <button type="button" className="sbtn outline sm" onClick={() => onTryOn(product)}>
                      Kiyib ko&apos;rish
                    </button>
                    <button type="button" className="ml-auto text-[13px] text-[color:var(--muted)] underline underline-offset-4 hover:text-[color:var(--ink)]" onClick={() => onToggleLike(product.id)}>
                      O&apos;chirish
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function Thumb({ product }: { product: Product }) {
  return (
    <div className="relative w-[84px] shrink-0 aspect-[3/4] rounded-[6px] overflow-hidden bg-[color:var(--sand)]">
      <Image src={product.image} alt="" fill className="object-cover mix-blend-multiply" sizes="84px" />
    </div>
  );
}

function Empty({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <div className="flex-1 grid place-items-center px-8 text-center">
      <div>
        <p className="display text-[26px] leading-tight">{title}</p>
        <p className="mt-2 text-[14px] leading-[1.6] text-[color:var(--muted)]">{text}</p>
        <button type="button" className="sbtn outline sm mt-6" onClick={onClose}>
          Xaridni davom ettirish
        </button>
      </div>
    </div>
  );
}
