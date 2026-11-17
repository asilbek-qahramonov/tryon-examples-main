import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated, unauthorized } from "@/lib/admin-auth";
import {
  NotFoundError,
  ValidationError,
  deleteProduct,
  parseProductFields,
  readImageFile,
  updateProduct,
} from "@/lib/product-store";

type Params = { params: Promise<{ id: string }> };

function errorResponse(err: unknown, action: string) {
  if (err instanceof ValidationError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof NotFoundError) {
    return NextResponse.json({ error: err.message }, { status: 404 });
  }
  console.error(`${action} product failed:`, err);
  return NextResponse.json(
    { error: "Saqlashda xatolik yuz berdi" },
    { status: 500 }
  );
}

export async function PUT(req: NextRequest, { params }: Params) {
  if (!isAuthenticated(req)) return unauthorized();
  const { id } = await params;

  try {
    const form = await req.formData();
    const fields = parseProductFields(form);
    const image = await readImageFile(form.get("image")); // optional on edit
    const product = await updateProduct(id, fields, image);
    return NextResponse.json({ product });
  } catch (err) {
    return errorResponse(err, "Update");
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!isAuthenticated(req)) return unauthorized();
  const { id } = await params;

  try {
    await deleteProduct(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Delete");
  }
}
