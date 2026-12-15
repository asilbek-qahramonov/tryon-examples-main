"use client";

import { CSSProperties, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Product } from "@/lib/products";
import { DEFAULT_DELIVERY, DeliverySettings, deliveryLine } from "@/lib/settings";
import { BagIcon, HeartIcon, ProductCard } from "@/components/ProductCard";
import { TryOnModal } from "@/components/TryOnModal";
import { PhotoTryOnModal } from "@/components/PhotoTryOnModal";
import { Cart, DrawerView, ShopDrawer } from "@/components/ShopDrawer";

// Favourites and bag live in this browser only (no accounts yet).
const LIKED_KEY = "shop.liked.v1";
const CART_KEY = "shop.cart.v1";

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode / storage blocked: keep working in memory
  }
}

// Categories are derived from the product name so admin-added items still land somewhere.
const CATEGORIES = [
  { id: "oyoq", label: "Oyoq kiyim", match: /shoe|sneaker|trainer|boot|loafer|sandal|krossovka|krasofka|poyabzal|etik|tufli|botinka/i },
  { id: "shim", label: "Shimlar", match: /pants|trousers|jeans|shorts|joggers|chinos|skirt|shim|jinsi|yubka/i },
  { id: "ustki", label: "Ustki kiyim", match: /jacket|blazer|bomber|coat|parka/i },
  { id: "hudi", label: "Hudi va sviterlar", match: /hoodie|crewneck|sweat|zip/i },
  { id: "futbolka", label: "Futbolka va polo", match: /t-shirt|tee|polo|shirt/i },
  { id: "bosh", label: "Bosh kiyimlar", match: /beanie|cap|hat/i },
] as const;
const OTHER = { id: "boshqa", label: "Boshqa" };

function categoryOf(product: Product) {
  return CATEGORIES.find((c) => c.match.test(product.name)) ?? OTHER;
}

type Sort = "tavsiya" | "arzon" | "qimmat";

export default function HomePage() {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("tavsiya");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [cart, setCart] = useState<Cart>({});
  const [stored, setStored] = useState(false);
  const [drawer, setDrawer] = useState<DrawerView | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [delivery, setDelivery] = useState<DeliverySettings>(DEFAULT_DELIVERY);
  const [photoTryOn, setPhotoTryOn] = useState(false);
  const [photoProduct, setPhotoProduct] = useState<Product | null>(null);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { delivery?: DeliverySettings; photoTryOn?: boolean } | null) => {
        if (data?.delivery) setDelivery(data.delivery);
        setPhotoTryOn(Boolean(data?.photoTryOn));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/products", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { products: Product[] }) => {
        if (cancelled) return;
        setProducts(data.products);
        // /shop?try=<id> (from the landing rail) opens live try-on for that piece.
        const tryId = new URLSearchParams(window.location.search).get("try");
        const wanted = tryId ? data.products.find((p) => p.id === tryId) : undefined;
        if (wanted) setSelectedProduct(wanted);
      })
      .catch((err) => {
        console.error("Failed to load products:", err);
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Restore favourites and bag after mount (localStorage is browser-only).
  useEffect(() => {
    const ids = loadJSON<unknown>(LIKED_KEY, []);
    if (Array.isArray(ids)) setLiked(new Set(ids.filter((x): x is string => typeof x === "string")));
    const c = loadJSON<unknown>(CART_KEY, {});
    if (c && typeof c === "object" && !Array.isArray(c)) {
      const clean: Cart = {};
      for (const [id, q] of Object.entries(c as Record<string, unknown>)) {
        if (typeof q === "number" && q > 0) clean[id] = Math.min(99, Math.floor(q));
      }
      setCart(clean);
    }
    setStored(true);
  }, []);

  useEffect(() => {
    if (stored) saveJSON(LIKED_KEY, [...liked]);
  }, [liked, stored]);

  useEffect(() => {
    if (stored) saveJSON(CART_KEY, cart);
  }, [cart, stored]);

  // Drop saved items whose product the admin has since deleted.
  useEffect(() => {
    if (!products || !stored) return;
    const ids = new Set(products.map((p) => p.id));
    setLiked((prev) => {
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
    setCart((prev) => {
      const entries = Object.entries(prev).filter(([id]) => ids.has(id));
      return entries.length === Object.keys(prev).length ? prev : Object.fromEntries(entries);
    });
  }, [products, stored]);

  const bag = Object.values(cart).reduce((n, q) => n + q, 0);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const closePhoto = useCallback(() => setPhotoProduct(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const categories = useMemo(() => {
    if (!products) return [];
    const all = [...CATEGORIES, OTHER];
    return all
      .map((c) => ({ ...c, items: products.filter((p) => categoryOf(p).id === c.id) }))
      .filter((c) => c.items.length > 0);
  }, [products]);

  const visible = useMemo(() => {
    if (!products) return [];
    const q = query.trim().toLowerCase();
    const list = products.filter(
      (p) => (filter === "all" || categoryOf(p).id === filter) && (!q || p.name.toLowerCase().includes(q))
    );
    if (sort === "arzon") list.sort((a, b) => a.price - b.price);
    if (sort === "qimmat") list.sort((a, b) => b.price - a.price);
    return list;
  }, [products, filter, sort, query]);

  const newIds = useMemo(() => new Set(products?.slice(0, 3).map((p) => p.id)), [products]);

  const hero = useMemo(() => {
    if (!products || products.length === 0) return [];
    const main = products.find((p) => categoryOf(p).id === "ustki") ?? products[0];
    return [main, ...products.filter((p) => p.id !== main.id).slice(0, 2)];
  }, [products]);

  const announceDelivery = deliveryLine(delivery);
  const perks = PERKS.flatMap((perk) => {
    if (perk.id !== "delivery") return [perk];
    if (!delivery.enabled) return [];
    const free = delivery.freeFrom > 0 ||   delivery.price === 0;
    const text = [
      delivery.freeFrom > 0 ? `$${delivery.freeFrom} dan yuqori` : delivery.price > 0 ? `$${delivery.price}` : null,
      delivery.days,
    ]
      .filter(Boolean)
      .join(" · ");
    return [{ ...perk, title: free ? "Bepul yetkazib berish" : "Yetkazib berish", text: text || delivery.regions }];
  });

  function toggleLike(id: string) {
    setLiked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function addToBag(product: Product) {
    setCart((prev) => ({ ...prev, [product.id]: Math.min(99, (prev[product.id] ?? 0) + 1) }));
    setToast(`${product.name} savatga qo'shildi`);
  }

  function setQty(id: string, qty: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(99, qty);
      return next;
    });
  }

  function pickCategory(id: string) {
    setFilter(id);
    setMenuOpen(false);
    document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" });
  }

  function onSubscribe(e: FormEvent) {
    e.preventDefault();
    setSubscribed(true);
  }

  return (
    <main className="store shop">
      {/* ============ ANNOUNCEMENT ============ */}
      <div className="announce">
        <span>Har bir kiyimni xarid qilishdan oldin kamerada kiyib ko&apos;ring.</span>
        {announceDelivery && (
          <>
            <span className="hidden md:inline opacity-50">·</span>
            <span className="hidden md:inline">{announceDelivery}</span>
          </>
        )}
      </div>

      {/* ============ HEADER ============ */}
      <header className="shop-header">
        <div className="px-site h-[68px] grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="flex items-center gap-7">
            <button
              type="button"
              className="icon-btn menu-btn -ml-2"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menyu"
              aria-expanded={menuOpen}
            >
              <MenuIcon open={menuOpen} />
            </button>
            <nav className="shop-nav hidden lg:flex gap-7" aria-label="Bo'limlar">
              <a href="#katalog" onClick={() => setFilter("all")}>Yangi kolleksiya</a>
              {CATEGORIES.slice(0, 3).map((c) => (
                <a key={c.id} href="#katalog" onClick={(e) => { e.preventDefault(); pickCategory(c.id); }}>
                  {c.label}
                </a>
              ))}
            </nav>
          </div>

          <a href="#top" className="logo" aria-label="Bosh sahifa">
            SnapFit
            <small>atelier</small>
          </a>

          <div className="flex items-center justify-end gap-1">
            <button type="button" className="icon-btn" onClick={() => setSearchOpen((v) => !v)} aria-label="Qidirish" aria-expanded={searchOpen}>
              <SearchIcon />
            </button>
            <button type="button" className="icon-btn like-btn relative" aria-label={`Sevimlilar: ${liked.size}`} onClick={() => setDrawer("liked")}>
              <HeartIcon />
              {liked.size > 0 && <span className="count">{liked.size}</span>}
            </button>
            <button type="button" className="icon-btn relative" aria-label={`Savat: ${bag}`} onClick={() => setDrawer("bag")}>
              <BagIcon />
              {bag > 0 && <span className="count">{bag}</span>}
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="px-site pb-4">
            <div className="search-box">
              <SearchIcon />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" });
                }}
                placeholder="Kiyim nomini yozing…"
                aria-label="Kiyim qidirish"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} className="text-[13px] underline underline-offset-4">
                  Tozalash
                </button>
              )}
            </div>
          </div>
        )}

        {menuOpen && (
          <nav className="mobile-menu lg:hidden" aria-label="Mobil menyu">
            <button type="button" onClick={() => pickCategory("all")}>Hammasi</button>
            {categories.map((c) => (
              <button key={c.id} type="button" onClick={() => pickCategory(c.id)}>
                {c.label}
                <span className="tnum text-[color:var(--muted)]">{c.items.length}</span>
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* ============ HERO ============ */}
      <section id="top" className="px-site pt-5 scroll-mt-24">
        <div className="hero">
          <div className="hero-copy">
            <span className="eyebrow">Kuz — Qish 2026</span>
            <h1 className="display text-[clamp(44px,6vw,96px)] leading-[0.95] mt-5">
              Yangi
              <br />
              <em className="italic">kolleksiya</em>
            </h1>
            <p className="mt-6 max-w-[400px] text-[16px] leading-[1.65] text-[color:var(--muted)]">
              Istalgan kiyimni tanlang — kamerangiz ochiladi va u ustingizda jonli
              ko&apos;rinadi. Kiyinish xonasiz, navbatsiz.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#katalog" className="sbtn">
                Xarid qilish
                <Arrow />
              </a>
              {hero[0] && (
                <button type="button" className="sbtn outline" onClick={() => setSelectedProduct(hero[0])}>
                  <span className="live-dot" aria-hidden="true" />
                  Hoziroq kiyib ko&apos;ring
                </button>
              )}
            </div>
          </div>

          <div className="hero-media">
            {hero.length === 0
              ? [0, 1, 2].map((i) => <div key={i} className={`hero-tile skel ${i === 0 ? "big" : ""}`} />)
              : hero.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`hero-tile ${i === 0 ? "big" : ""}`}
                    onClick={() => setSelectedProduct(p)}
                    aria-label={`Kiyib ko'rish: ${p.name}`}
                  >
                    <Image src={p.image} alt="" fill className="object-cover" sizes="(max-width: 1024px) 50vw, 30vw" priority />
                    <span className="hero-tag">
                      <span>{p.name}</span>
                      <span className="tnum">${p.price}</span>
                    </span>
                  </button>
                ))}
          </div>
        </div>
      </section>

      {/* ============ PERKS ============ */}
      <section className="px-site">
        <ul className="perks" style={{ "--n": perks.length } as CSSProperties}>
          {perks.map((perk) => (
            <li key={perk.title}>
              <span className="perk-ic" aria-hidden="true">{perk.icon}</span>
              <span>
                <b>{perk.title}</b>
                <span>{perk.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* ============ CATEGORIES ============ */}
      {categories.length > 0 && (
        <section className="px-site pt-[clamp(56px,8vw,110px)]">
          <div className="flex items-end justify-between gap-6 mb-7">
            <h2 className="display text-[clamp(32px,3.6vw,52px)] leading-none">Kategoriyalar</h2>
            <a href="#katalog" className="link-u text-[14px]" onClick={() => setFilter("all")}>Hammasini ko&apos;rish</a>
          </div>
          <div className="cats">
            {categories.map((c) => (
              <button key={c.id} type="button" className="cat" onClick={() => pickCategory(c.id)}>
                <span className="cat-img">
                  <Image src={c.items[0].image} alt="" fill className="object-cover" sizes="(max-width: 768px) 50vw, 25vw" />
                </span>
                <span className="mt-3 flex items-baseline justify-between gap-3">
                  <span className="text-[16px] font-medium">{c.label}</span>
                  <span className="tnum text-[13px] text-[color:var(--muted)]">{c.items.length} ta</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ============ CATALOG ============ */}
      <section id="katalog" className="px-site pt-[clamp(56px,8vw,110px)] pb-[clamp(64px,9vw,120px)] scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <h2 className="display text-[clamp(32px,3.6vw,52px)] leading-none">
            Katalog
            {products && <span className="tnum font-body text-[15px] text-[color:var(--muted)] ml-3 align-middle">{visible.length} mahsulot</span>}
          </h2>
          <label className="sort">
            <span className="text-[color:var(--muted)]">Saralash:</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="tavsiya">Tavsiya etilgan</option>
              <option value="arzon">Arzonroq avval</option>
              <option value="qimmat">Qimmatroq avval</option>
            </select>
          </label>
        </div>

        <div className="chips" role="tablist" aria-label="Kategoriya bo'yicha filtr">
          <button type="button" role="tab" aria-selected={filter === "all"} className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
            Hammasi
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={filter === c.id} className={filter === c.id ? "on" : ""} onClick={() => setFilter(c.id)}>
              {c.label}
            </button>
          ))}
        </div>

        {loadError ? (
          <div className="rounded-[6px] border border-[color:var(--line2)] px-6 py-10 text-center">
            <p className="text-[16px]">Mahsulotlar yuklanmadi.</p>
            <p className="mt-1 text-[14px] text-[color:var(--muted)]">Internetni tekshirib, sahifani yangilang.</p>
            <button type="button" onClick={() => window.location.reload()} className="sbtn outline sm mt-6">
              Sahifani yangilash
            </button>
          </div>
        ) : products === null ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-[clamp(12px,1.6vw,24px)] gap-y-12" aria-label="Yuklanmoqda">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[3/4] rounded-[6px] bg-[color:var(--sand)] animate-pulse" />
                <div className="mt-4 h-4 w-2/3 rounded bg-[color:var(--sand)]" />
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-[16px]">Hech narsa topilmadi.</p>
            <button type="button" className="sbtn outline sm mt-5" onClick={() => { setQuery(""); setFilter("all"); }}>
              Filtrlarni tozalash
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-[clamp(12px,1.6vw,24px)] gap-y-[clamp(32px,4vw,52px)]">
            {visible.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                category={categoryOf(product).label}
                isNew={newIds.has(product.id)}
                liked={liked.has(product.id)}
                onLike={() => toggleLike(product.id)}
                onAdd={() => addToBag(product)}
                onTryOn={() => setSelectedProduct(product)}
                onPhotoTryOn={photoTryOn ? () => setPhotoProduct(product) : undefined}
              />
            ))}
          </div>
        )}
      </section>

      {/* ============ VIRTUAL FITTING BANNER ============ */}
      <section id="qanday" className="fit-band px-site py-[clamp(64px,9vw,120px)] scroll-mt-16">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-20 items-start">
          <div>
            <span className="eyebrow light">Virtual kiyinish xonasi</span>
            <h2 className="display text-[clamp(38px,5vw,76px)] leading-[0.98] mt-5">
              Oynangiz —
              <br />
              <em className="italic">kamerangiz.</em>
            </h2>
          </div>
          <ol className="grid gap-px sm:grid-cols-3 bg-white/15 rounded-[8px] overflow-hidden">
            {STEPS.map((step, i) => (
              <li key={step.title} className="bg-[color:var(--graphite)] p-6 md:p-7">
                <span className="display italic text-[40px] leading-none text-white/55">{i + 1}</span>
                <h3 className="mt-6 text-[18px] font-medium">{step.title}</h3>
                <p className="mt-2 text-[14px] leading-[1.6] text-white/65">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============ NEWSLETTER ============ */}
      <section className="px-site py-[clamp(56px,8vw,100px)] bg-[color:var(--sand)]">
        <div className="max-w-[640px] mx-auto text-center">
          <h2 className="display text-[clamp(30px,3.4vw,48px)] leading-tight">Yangiliklardan birinchi bo&apos;lib xabardor bo&apos;ling</h2>
          <p className="mt-3 text-[15px] text-[color:var(--muted)]">Yangi kolleksiyalar va maxsus takliflar haqida xat yuboramiz.</p>
          {subscribed ? (
            <p className="mt-8 text-[16px] font-medium">Rahmat! Siz obuna bo&apos;ldingiz.</p>
          ) : (
            <form onSubmit={onSubscribe} className="news">
              <input type="email" required placeholder="Email manzilingiz" aria-label="Email manzil" />
              <button type="submit" className="sbtn">Obuna bo&apos;lish</button>
            </form>
          )}
        </div>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="shop-footer px-site pt-16 pb-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <span className="logo !items-start">SnapFit<small>atelier</small></span>
            <p className="mt-4 max-w-[300px] text-[14px] leading-[1.6] text-white/60">
              Kiyimni sotib olishdan oldin o&apos;zingizda ko&apos;ring — real vaqtda, o&apos;z kamerangizda.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="https://codersteam.uz/uz"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[14px] font-medium text-[color:var(--coal)] transition-opacity hover:opacity-85"
              >
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
                </svg>
                codersteam.uz
              </a>
              <a
                href="https://t.me/+463o7Rd5C8AxNmYy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#229ED9] px-5 py-2.5 text-[14px] font-medium text-white transition-opacity hover:opacity-85"
              >
                <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
                  <path d="M21.4 4.2 2.9 11.3c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.4-1.5zM8.6 14l9-5.7c.4-.3.8-.1.5.2l-7.6 6.9-.3 3.2z" />
                </svg>
                Telegram
              </a>
            </div>
          </div>
          {FOOTER_COLS.map((col) => (
            <div key={col.title}>
              <h3 className="text-[12px] uppercase tracking-[0.16em] text-white/45">{col.title}</h3>
              <ul className="mt-4 flex flex-col gap-2.5 text-[14px] text-white/80">
                {col.links.map((l) => (
                  <li key={l}><a href="#katalog" className="hover:text-white transition-colors">{l}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 pt-6 border-t border-white/10 flex flex-wrap justify-between gap-3 text-[13px] text-white/45">
          <span>© 2026 SnapFit atelier</span>
          <span>Virtual kiyib ko&apos;rish — SnapFit AI</span>
        </div>
      </footer>

      {toast && (
        <div className="toast" role="status">
          <BagIcon />
          {toast}
          <button type="button" className="underline underline-offset-4 ml-1" onClick={() => { setToast(null); setDrawer("bag"); }}>
            Savatni ko&apos;rish
          </button>
        </div>
      )}

      {drawer && (
        <ShopDrawer
          view={drawer}
          products={products ?? []}
          liked={liked}
          cart={cart}
          delivery={delivery}
          onView={setDrawer}
          onClose={closeDrawer}
          onToggleLike={toggleLike}
          onAdd={addToBag}
          onSetQty={setQty}
          onTryOn={(p) => { setDrawer(null); setSelectedProduct(p); }}
          onOrdered={() => setCart({})}
        />
      )}

      {photoProduct && (
        <PhotoTryOnModal product={photoProduct} onClose={closePhoto} onAdd={addToBag} />
      )}

      {selectedProduct && (
        <TryOnModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </main>
  );
}

const STEPS = [
  {
    title: "Kiyimni tanlang",
    text: "Katalogdagi istalgan buyumni bosing — kamera o'sha zahoti ochiladi.",
  },
  {
    title: "Qolipga turing",
    text: "Boshingiz va yelkalaringizni ekrandagi qolipga moslang. Tizim sizni o'zi sezadi.",
  },
  {
    title: "Jonli ko'ring",
    text: "Bir necha soniyada kiyim ustingizda paydo bo'ladi va harakatingizga ergashadi.",
  },
];

const PERKS = [
  {
    id: "tryon",
    title: "Virtual kiyib ko'rish",
    text: "Kamerangizda, real vaqtda",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.6l1.4-2h7l1.4 2h1.6A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" /><circle cx="12" cy="13" r="3.6" /></svg>
    ),
  },
  {
    id: "delivery",
    title: "Bepul yetkazib berish",
    text: "$100 dan yuqori buyurtmalarga",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>
    ),
  },
  {
    id: "returns",
    title: "30 kun qaytarish",
    text: "Mos kelmasa — almashtiramiz",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" /></svg>
    ),
  },
  {
    id: "payment",
    title: "Xavfsiz to'lov",
    text: "Karta yoki naqd pul",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
    ),
  },
];

const FOOTER_COLS = [
  { title: "Do'kon", links: ["Yangi kolleksiya", "Ustki kiyim", "Hudi va sviterlar", "Bosh kiyimlar"] },
  { title: "Yordam", links: ["Yetkazib berish", "Qaytarish", "O'lcham jadvali", "Bog'lanish"] },
  { title: "Kompaniya", links: ["Biz haqimizda", "Do'konlar", "Instagram", "Telegram"] },
];

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M3.5 7h17M3.5 12h17M3.5 17h17" />}
    </svg>
  );
}
