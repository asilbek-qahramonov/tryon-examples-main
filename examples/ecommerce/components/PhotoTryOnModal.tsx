"use client";

import { useEffect, useRef, useState } from "react";
import { Product } from "@/lib/products";
import { resizeImageBlob } from "@/lib/image-utils";

interface PhotoTryOnModalProps {
  product: Product;
  onClose: () => void;
  onAdd: (product: Product) => void;
}

type Step = "pick" | "working" | "done";

// Shown while Photoroom works (usually 20–40 s), so the wait feels alive.
const WAIT_LINES = [
  "Rasmingiz yuklanmoqda…",
  "Kiyim o'lchamga moslanmoqda…",
  "Mato va soyalar chizilmoqda…",
  "Oxirgi tekshiruv…",
];

export function PhotoTryOnModal({ product, onClose, onAdd }: PhotoTryOnModalProps) {
  const [step, setStep] = useState<Step>("pick");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [added, setAdded] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Free object URLs when they are replaced or the modal closes.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);

  useEffect(() => {
    if (step !== "working") return;
    setLine(0);
    const t = setInterval(() => setLine((n) => Math.min(n + 1, WAIT_LINES.length - 1)), 7000);
    return () => clearInterval(t);
  }, [step]);

  // Escape closes; the page behind doesn't scroll.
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

  async function pick(file: File | null) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Rasm faylini tanlang");
    try {
      // Phone photos are large; 1600 px is plenty and uploads fast.
      const small = await resizeImageBlob(file, 1600);
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
    } catch {
      setError("Bu rasmni ochib bo'lmadi. Boshqasini tanlang");
    }
  }

  async function run() {
    if (!photo) return;
    setStep("working");
    setError(null);
    try {
      const body = new FormData();
      body.append("productId", product.id);
      body.append("person", photo, "person.jpg");
      const res = await fetch("/api/photo-tryon", { method: "POST", body });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Rasm yaratilmadi. Qayta urinib ko'ring");
      }
      setResult(URL.createObjectURL(await res.blob()));
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Internet bilan muammo");
      setStep("pick");
    }
  }

  function again() {
    setResult(null);
    setPhoto(null);
    setPreview(null);
    setStep("pick");
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="pt-back" onClick={onClose}>
      <div className="pt-panel" role="dialog" aria-modal="true" aria-label={`Rasmda kiyib ko'rish: ${product.name}`} onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-3 px-5 py-4 border-b border-[color:var(--line2)]">
          <div className="relative w-[42px] shrink-0 aspect-[3/4] rounded-[4px] overflow-hidden bg-[color:var(--sand)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={product.image} alt="" className="absolute inset-0 w-full h-full object-cover mix-blend-multiply" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[color:var(--muted)]">Rasmda kiyib ko&apos;rish</p>
            <h2 className="text-[16px] font-medium truncate">{product.name} · <span className="tnum">${product.price}</span></h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {step === "done" && result ? (
            <div className="flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={result} alt={`Siz ${product.name} kiyimida`} className="w-full max-h-[62vh] object-contain rounded-[8px] bg-[color:var(--sand)]" />
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" className="sbtn" onClick={() => { onAdd(product); setAdded(true); }}>
                  {added ? "Savatga qo'shildi ✓" : `Savatga qo'shish · $${product.price}`}
                </button>
                <a href={result} download={`${product.name}.png`} className="sbtn outline">Yuklab olish</a>
                <button type="button" className="sbtn outline" onClick={again}>Boshqa rasm</button>
              </div>
            </div>
          ) : step === "working" ? (
            <div className="py-10 flex flex-col items-center text-center">
              {preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="w-40 aspect-[3/4] object-cover rounded-[8px] opacity-60 animate-pulse" />
              )}
              <p className="mt-6 text-[16px]" aria-live="polite">{WAIT_LINES[line]}</p>
              <p className="mt-1 text-[13px] text-[color:var(--muted)]">Odatda 20–40 soniya. Oynani yopmang.</p>
            </div>
          ) : (
            <div>
              <p className="text-[15px] leading-[1.6]">
                Boshdan beligacha (yoki to&apos;liq bo&apos;yingiz) ko&apos;rinadigan rasmingizni tanlang.
                Yorug&apos; joyda, oldidan tushilgan rasm eng yaxshi natija beradi.
              </p>

              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                id="pt-file"
                onChange={(e) => pick(e.target.files?.[0] ?? null)}
              />
              <label htmlFor="pt-file" className="pt-drop mt-4">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Tanlangan rasm" className="max-h-[42vh] w-auto rounded-[6px]" />
                ) : (
                  <span className="flex flex-col items-center gap-2 py-8">
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.6l1.4-2h7l1.4 2h1.6A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
                      <circle cx="12" cy="13" r="3.6" />
                    </svg>
                    <b className="text-[15px] font-medium">Rasmga tushish yoki tanlash</b>
                    <span className="text-[13px] text-[color:var(--muted)]">JPG, PNG yoki WEBP</span>
                  </span>
                )}
              </label>

              {error && <p className="mt-3 text-[14px] text-[color:var(--accent)]" role="alert">{error}</p>}

              <button type="button" className="sbtn w-full justify-center mt-5 disabled:opacity-50" disabled={!photo} onClick={run}>
                Kiyib ko&apos;rish
              </button>
              <p className="mt-3 text-[12px] leading-[1.5] text-[color:var(--muted)] text-center">
                Rasmingiz natija yaratish uchun Photoroom xizmatiga yuboriladi va do&apos;konda saqlanmaydi.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
