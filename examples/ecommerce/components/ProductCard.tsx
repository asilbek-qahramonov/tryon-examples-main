import { Product } from "@/lib/products";
import Image from "next/image";

interface ProductCardProps {
  product: Product;
  onTryOn: () => void;
  index?: number;
}

export function ProductCard({ product, onTryOn, index }: ProductCardProps) {
  return (
    <button
      type="button"
      onClick={onTryOn}
      className="card group"
      aria-label={`Kiyib ko'rish: ${product.name}, $${product.price}`}
    >
      <span className="tile block">
        <Image
          src={product.image}
          alt={product.name}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
        />
        {index !== undefined && (
          <span className="idx tnum">{String(index + 1).padStart(2, "0")}</span>
        )}
        <span className="try">
          <CameraIcon />
          Kiyib ko&apos;rish
        </span>
      </span>
      <span className="mt-4 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <span className="name min-w-0 break-words text-[15px] font-medium leading-snug">{product.name}</span>
        <span className="tnum text-[15px] text-[color:var(--fg2)] shrink-0">${product.price}</span>
      </span>
    </button>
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
