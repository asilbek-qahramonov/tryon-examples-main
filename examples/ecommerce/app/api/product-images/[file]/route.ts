import { NextRequest, NextResponse } from "next/server";
import { IMAGE_CONTENT_TYPES, readUploadedImage } from "@/lib/product-store";

type Params = { params: Promise<{ file: string }> };

// Serves admin-uploaded images from data/uploads. Files added to public/
// after a production build are not served by Next.js, hence this route.
export async function GET(_req: NextRequest, { params }: Params) {
  const { file } = await params;
  const data = await readUploadedImage(file);
  if (!data) return new NextResponse("Not found", { status: 404 });

  const ext = file.slice(file.lastIndexOf(".") + 1);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": IMAGE_CONTENT_TYPES[ext] ?? "application/octet-stream",
      // File names are random UUIDs and never reused, so caching forever is safe.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
