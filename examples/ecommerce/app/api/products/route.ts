import { NextResponse } from "next/server";
import { readProducts } from "@/lib/product-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await readProducts();
    return NextResponse.json({ products });
  } catch (err) {
    console.error("Reading products failed:", err);
    return NextResponse.json(
      { error: "Could not load products" },
      { status: 500 }
    );
  }
}
