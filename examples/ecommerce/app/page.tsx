"use client";

import { CSSProperties, useEffect, useState } from "react";
import Image from "next/image";
import { Product } from "@/lib/products";
import { ProductCard } from "@/components/ProductCard";
import { TryOnModal } from "@/components/TryOnModal";

const RAIL_COUNT = 6;

export default function HomePage() {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/products", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { products: Product[] }) => {
        if (!cancelled) setProducts(data.products);
      })
      .catch((err) => {
        console.error("Failed to load products:", err);
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const railProducts = products?.slice(0, RAIL_COUNT) ?? [];

  return (
    <main className="store">
      {/* ============ HERO: the rail ============ */}
      <section id="top" className="stage" aria-label="Yangi kolleksiya">
        <div className="bigword" aria-hidden="true">Urban</div>

        <header className="relative z-10 px-site h-[76px] grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <a href="#top" className="text-[17px] font-medium tracking-[0.3em] justify-self-start" aria-label="Urban — bosh sahifa">
            URBAN
          </a>
          <nav className="nav hidden md:flex gap-8 text-[14px]" aria-label="Bo'limlar">
            <a href="#katalog">Katalog</a>
            <a href="#qanday">Qanday ishlaydi</a>
          </nav>
          <a href="#katalog" className="pill-cta justify-self-end">
            <span className="live-dot" aria-hidden="true" />
            Kiyib ko&apos;rish
          </a>
        </header>

        <div className="rail-zone">
          <div className="rail" aria-hidden="true" />
          <div className="rail-items">
            {products === null && !loadError
              ? Array.from({ length: RAIL_COUNT }).map((_, i) => (
                  <div
                    key={i}
                    className="hang ghost-hang"
                    style={{ "--dd": `${i * 0.08}s` } as CSSProperties}
                    aria-hidden="true"
                  >
                    <Hook />
                    <div className="print" />
                  </div>
                ))
              : railProducts.map((product, i) => (
                  <button
                    key={product.id}
                    type="button"
                    className="hang"
                    style={{ "--dd": `${0.15 + i * 0.09}s` } as CSSProperties}
                    onClick={() => setSelectedProduct(product)}
                    aria-label={`Kiyib ko'rish: ${product.name}, $${product.price}`}
                  >
                    <Hook />
                    <span className="print block">
                      <Image
                        src={product.image}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="200px"
                        priority={i < 4}
                      />
                    </span>
                    <span className="tip block">
                      <span className="block text-[14px] font-medium leading-tight">{product.name}</span>
                      <span className="block text-[13px] text-[color:var(--fg2)] tnum mt-0.5">${product.price} · kiyib ko&apos;rish</span>
                    </span>
                  </button>
                ))}
          </div>
          <div className="rail-floor" aria-hidden="true" />
        </div>

        <div className="relative z-10 mt-auto px-site pb-[clamp(28px,5vh,56px)] grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-end">
          <h1 className="display text-[clamp(46px,5.6vw,92px)] leading-[0.95]">
            Avval kiyib ko&apos;ring,
            <br />
            <em className="italic">keyin</em> oling.
          </h1>
          <div className="max-w-[440px] lg:justify-self-end">
            <p className="text-[16px] leading-[1.6] text-[color:var(--fg2)]">
              Istalgan kiyimni bosing — kamerangiz ochiladi va kiyim ustingizda
              jonli ko&apos;rinadi. Kiyinish xonasiz, navbatsiz.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#katalog" className="btn">
                Katalogni ochish
                <Arrow />
              </a>
              <a href="#qanday" className="btn ghost">
                Qanday ishlaydi
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ============ MARQUEE ============ */}
      <div className="marq" aria-hidden="true">
        <div className="marq-track">
          {[0, 1].map((k) => (
            <div key={k} className="flex items-center gap-[34px] pr-[34px]">
              <span>Virtual kiyib ko&apos;rish</span>
              <Star />
              <span className="i">jonli efirda</span>
              <Star />
              <span>Kuz — Qish 2026</span>
              <Star />
              <span className="i">o&apos;z kamerangizda</span>
              <Star />
            </div>
          ))}
        </div>
      </div>

      {/* ============ HOW IT WORKS ============ */}
      <section
        id="qanday"
        className="bg-[color:var(--mist)] text-[color:var(--ink)] px-site py-[clamp(72px,11vw,150px)] scroll-mt-4"
      >
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
          <h2 className="display text-[clamp(40px,5.4vw,80px)] leading-[0.98]">
            Oynangiz —
            <br />
            <em className="italic">kamerangiz.</em>
          </h2>
          <ol className="border-t border-[color:var(--iline)]">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="grid grid-cols-[56px_minmax(0,1fr)] md:grid-cols-[88px_minmax(0,0.9fr)_minmax(0,1.1fr)] gap-x-6 gap-y-2 py-7 md:py-9 border-b border-[color:var(--iline)]"
              >
                <span className="display italic text-[34px] md:text-[44px] leading-none text-[color:var(--ink2)]">
                  {i + 1}
                </span>
                <h3 className="text-[19px] md:text-[21px] font-medium leading-snug">{step.title}</h3>
                <p className="col-start-2 md:col-start-3 text-[15px] leading-[1.6] text-[color:var(--ink2)] max-w-[44ch]">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============ CATALOG ============ */}
      <section id="katalog" className="px-site pt-[clamp(72px,10vw,140px)] pb-[clamp(80px,10vw,140px)] scroll-mt-4">
        <div className="flex flex-wrap items-end justify-between gap-6 mb-[clamp(36px,5vw,64px)]">
          <h2 className="display text-[clamp(44px,6vw,88px)] leading-[0.95]">
            Katalog
            {products && (
              <em className="italic text-[color:var(--fg3)] text-[0.5em] align-top ml-3 tnum">
                {products.length} ta
              </em>
            )}
          </h2>
          <p className="max-w-[360px] text-[15px] leading-[1.6] text-[color:var(--fg2)]">
            Kiyimni tanlang — kamerangizda o&apos;zingizda ko&apos;ring. Kerakli
            ruxsatni brauzer bir marta so&apos;raydi.
          </p>
        </div>

        {loadError ? (
          <div className="rounded-[4px] border border-[color:var(--line)] px-6 py-10 text-center">
            <p className="text-[16px]">Mahsulotlar yuklanmadi.</p>
            <p className="mt-1 text-[14px] text-[color:var(--fg2)]">
              Internetni tekshirib, sahifani yangilang.
            </p>
            <button type="button" onClick={() => window.location.reload()} className="btn ghost sm mt-6">
              Sahifani yangilash
            </button>
          </div>
        ) : products === null ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-[clamp(12px,1.6vw,24px)] gap-y-12" aria-label="Yuklanmoqda">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[3/4] rounded-[4px] bg-[rgba(241,241,239,0.06)] animate-pulse" />
                <div className="mt-4 h-4 w-2/3 rounded bg-[rgba(241,241,239,0.06)]" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <p className="text-[16px] text-[color:var(--fg2)]">Hozircha kiyimlar yo&apos;q. Tez orada qo&apos;shiladi.</p>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-[clamp(12px,1.6vw,24px)] gap-y-[clamp(36px,4vw,56px)]">
            {products.map((product, i) => (
              <ProductCard
                key={product.id}
                product={product}
                index={i}
                onTryOn={() => setSelectedProduct(product)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="bg-[color:var(--coal)] px-site pt-[clamp(56px,8vw,110px)] pb-8 overflow-hidden">
        <p className="display text-[clamp(84px,19vw,300px)] leading-[0.8] text-center tracking-[-0.02em]">
          Ur<em className="italic">ban</em>
        </p>
        <div className="mt-10 pt-6 border-t border-[color:var(--line)] flex flex-wrap justify-between gap-3 text-[13px] text-[color:var(--fg3)]">
          <span>© 2026 Urban</span>
          <span>Virtual kiyib ko&apos;rish — Decart AI</span>
        </div>
      </footer>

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
    text: "Katalogdagi yoki ilgichdagi istalgan buyumni bosing — kamera o'sha zahoti ochiladi.",
  },
  {
    title: "Qolipga turing",
    text: "Boshingiz va yelkalaringizni ekrandagi qolipga moslang. Tizim sizni o'zi sezadi va boshlaydi.",
  },
  {
    title: "Jonli ko'ring",
    text: "Bir necha soniyada kiyim ustingizda paydo bo'ladi va harakatlaringizga ergashadi.",
  },
];

function Hook() {
  return (
    <svg className="hook" viewBox="0 0 34 46" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="hookMetal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6b6f76" />
          <stop offset="0.45" stopColor="#e9eaec" />
          <stop offset="1" stopColor="#7d8188" />
        </linearGradient>
      </defs>
      <path
        d="M17 1.5c-4.6 0-7.4 3-7.4 6.6 0 3.4 2.6 5.6 5.6 6.2 1 .2 1.8 1 1.8 2V34"
        stroke="url(#hookMetal)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="9" y="33" width="16" height="12" rx="2" fill="url(#hookMetal)" />
      <rect x="9" y="40.5" width="16" height="1.2" fill="rgba(0,0,0,.25)" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 12h16M14 6l6 6-6 6" />
    </svg>
  );
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5z" />
    </svg>
  );
}
