export interface Product {
  id: string;
  name: string;
  image: string;
  prompt: string;
  price: number;
}

export type ProductInput = Omit<Product, "id">;

// Which part of the body the garment covers. "upper" items only need head and
// shoulders in frame; "full" items (trousers, shoes, dresses) need the whole
// body, feet included, so the try-on camera asks the person to step back.
export type GarmentZone = "upper" | "full";

const FULL_BODY_RE =
  /\b(pants|trousers|jeans|shorts|skirt|leggings|joggers|chinos|bottoms?|dress|jumpsuit|overalls|suit|shoes?|sneakers?|trainers?|boots?|loafers?|sandals?|heels|footwear)\b|shim|jinsi|yubka|kostyum|krossovka|krasofka|poyabzal|oyoq ?kiyim|etik|tufli|shippak|botinka/i;

// Prompts read "Substitute the current <target> with <new garment>"; the target
// says what is being replaced. Descriptions after "with" are ignored, so a
// blazer "worn over a dress shirt" stays upper-body.
const TARGET_RE = /\bcurrent\s+(.+?)\s+with\b/i;

export function garmentZone(product: Pick<Product, "name" | "prompt">): GarmentZone {
  const target = product.prompt.match(TARGET_RE)?.[1];
  const text = target ?? `${product.name} ${product.prompt}`;
  return FULL_BODY_RE.test(text) ? "full" : "upper";
}

// Validation limits shared by the admin form (client) and the admin API (server).
export const PRODUCT_LIMITS = {
  nameMax: 100,
  promptMin: 10,
  promptMax: 500,
  priceMax: 10_000_000,
  imageMaxBytes: 5 * 1024 * 1024,
  imageTypes: ["image/png", "image/jpeg", "image/webp"],
} as const;

// Built-in catalog. Used until an admin saves the first change,
// after which the catalog lives in data/products.json.
const SEED_PRODUCTS: ProductInput[] = [
  {
    name: "SnapFit Beanie",
    image: "/products/decart-beanie.png",
    prompt:
      "Substitute the current headwear with a navy blue knit beanie with a white cross logo on the fold",
    price: 35,
  },
  {
    name: "SnapFit Bomber Jacket",
    image: "/products/decart-bomber.png",
    prompt:
      "Substitute the current top with a black bomber jacket with a blue cross logo on the chest and a zip front",
    price: 149,
  },
  {
    name: "SnapFit Cap",
    image: "/products/decart-cap.png",
    prompt:
      'Substitute the current headwear with a black baseball cap with a blue cross logo and "SnapFit" text',
    price: 29,
  },
  {
    name: "SnapFit Crewneck",
    image: "/products/decart-crewneck.png",
    prompt:
      'Substitute the current top with a grey crewneck sweatshirt with a large blue cross logo and "SnapFit" text on the front',
    price: 89,
  },
  {
    name: "SnapFit Hoodie",
    image: "/products/decart-hoodie.png",
    prompt:
      "Substitute the current top with a navy blue hoodie with a white cross logo on the chest and a kangaroo pocket",
    price: 99,
  },
  {
    name: "SnapFit Polo",
    image: "/products/decart-polo.png",
    prompt:
      "Substitute the current top with a navy blue polo shirt with a white cross logo on the chest",
    price: 69,
  },
  {
    name: "SnapFit T-Shirt",
    image: "/products/decart-tshirt.png",
    prompt:
      "Substitute the current top with a navy blue t-shirt with a white cross logo on the chest",
    price: 45,
  },
  {
    name: "SnapFit Zip-Up Hoodie",
    image: "/products/decart-zipup.png",
    prompt:
      "Substitute the current top with a black zip-up hoodie with a blue cross logo on the chest",
    price: 109,
  },
  {
    name: "SnapFit Rain Jacket",
    image: "/products/decart-rainjacket.png",
    prompt:
      "Substitute the current top with a yellow hooded rain jacket with a grey SnapFit cross logo on the chest and zip front",
    price: 129,
  },
  {
    name: "SnapFit Blazer",
    image: "/products/decart-blazer.png",
    prompt:
      "Substitute the current top with a navy blue blazer with a white SnapFit cross logo on the chest, worn over a light blue dress shirt and navy tie",
    price: 199,
  },
];

export const DEFAULT_PRODUCTS: Product[] = SEED_PRODUCTS.map((p) => ({
  id: p.image.replace(/^\/products\//, "").replace(/\.\w+$/, ""),
  ...p,
}));
