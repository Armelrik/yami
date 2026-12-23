import { imageType, readImage } from "../../../../lib/catalog";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const bytes = await readImage((await params).id);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": imageType(bytes) ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
