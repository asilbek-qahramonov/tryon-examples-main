import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated, unauthorized } from "@/lib/admin-auth";
import {
  ValidationError,
  createProduct,
  parseProductFields,
  readImageFile,
} from "@/lib/product-store";

export async function POST(req: NextRequest) {
  if (!isAuthenticated(req)) return unauthorized();

  try {
    const form = await req.formData();
    const fields = parseProductFields(form);
    const image = await readImageFile(form.get("image"));
    if (!image) throw new ValidationError("Mahsulot rasmini tanlang");

    const product = await createProduct(fields, image);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Create product failed:", err);
    return NextResponse.json(
      { error: "Saqlashda xatolik yuz berdi" },
      { status: 500 }
    );
  }
}
