import { Product } from "@/lib/products";
import Image from "next/image";

interface ProductCardProps {
  product: Product;
  onTryOn: () => void;
  category?: string;
  isNew?: boolean;
  liked?: boolean;
  onLike?: () => void;
  onAdd?: () => void;
  onPhotoTryOn?: () => void;
}

export function ProductCard({ product, onTryOn, category, isNew, liked, onLike, onAdd, onPhotoTryOn }: ProductCardProps) {
  return (
    <article className="pcard group">
      <div className="pcard-media">
        <button
          type="button"
          onClick={onTryOn}
          className="absolute inset-0"
          aria-label={`Kiyib ko'rish: ${product.name}, $${product.price}`}
        >
          <Image
            src={product.image}
            alt={product.name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
          />
        </button>
        {isNew && <span className="pcard-badge">Yangi</span>}
        {onLike && (
          <button
            type="button"
            onClick={onLike}
            className={`pcard-like ${liked ? "on" : ""}`}
            aria-label={liked ? "Sevimlilardan olib tashlash" : "Sevimlilarga qo'shish"}
            aria-pressed={liked}
          >
            <HeartIcon />
          </button>
        )}
        <div className="pcard-actions">
          <button type="button" onClick={onTryOn} className="pcard-try">
            <CameraIcon />
            Kiyib ko&apos;rish
          </button>
          {onPhotoTryOn && (
            <button type="button" onClick={onPhotoTryOn} className="pcard-photo" aria-label={`Rasmda kiyib ko'rish: ${product.name}`} title="Rasmda kiyib ko'rish">
              <PhotoIcon />
            </button>
          )}
          {onAdd && (
            <button type="button" onClick={onAdd} className="pcard-add" aria-label={`Savatga qo'shish: ${product.name}`}>
              <BagIcon />
            </button>
          )}
        </div>
      </div>
      <div className="mt-3.5 flex flex-col gap-1">
        {category && <span className="text-[11px] uppercase tracking-[0.16em] text-[color:var(--muted)]">{category}</span>}
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 break-words text-[15px] leading-snug">{product.name}</h3>
          <span className="tnum text-[15px] font-medium shrink-0">${product.price}</span>
        </div>
      </div>
    </article>
  );
}

function CameraIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.6l1.4-2h7l1.4 2h1.6A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
      <circle cx="12" cy="13" r="3.6" />
    </svg>
  );
}

function PhotoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M20.5 15.5l-5-5L6 19.5" />
    </svg>
  );
}

export function HeartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.9 4.5 7.3 4.5c2 0 3.5 1.1 4.7 2.8 1.2-1.7 2.7-2.8 4.7-2.8 3.4 0 5.7 3.3 4.5 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" />
    </svg>
  );
}

export function BagIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M5 8h14l-1 12.5H6z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  );
}
