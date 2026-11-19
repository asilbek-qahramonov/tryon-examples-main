"use client";

import { useEffect } from "react";
import Image from "next/image";
import { Product } from "@/lib/products";
import { DeliverySettings } from "@/lib/settings";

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
}

export function deliveryFee(subtotal: number, d: DeliverySettings): number {
  if (!d.enabled || subtotal === 0) return 0;
  if (d.freeFrom > 0 && subtotal >= d.freeFrom) return 0;
  return d.price;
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
}: ShopDrawerProps) {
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

        {view === "bag" ? (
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
                <button type="button" className="sbtn w-full justify-center mt-4" disabled title="Buyurtma qabul qilish hali ulanmagan">
                  Buyurtma berish
                </button>
                <p className="mt-2 text-center text-[12px] text-[color:var(--muted)]">Buyurtma qabul qilish tez orada ishga tushadi</p>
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
