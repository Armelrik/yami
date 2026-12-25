import sharp from "sharp";
import { getCatalog, readImage } from "../../../../lib/catalog";
const WIDTH = 1200,
  HEIGHT = 630;
// Image d'aperçu d'un lien partagé, en JPEG : WhatsApp lit mal le WebP.
// Photo du restaurant, ou à défaut d'un de ses plats, avec le logo.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { origin } = new URL(req.url);
  const usual = () => Response.redirect(origin + "/apercu.jpg", 302);
  const file = async (path: string) => {
    const r = await fetch(origin + path);
    if (!r.ok) throw Error("Image absente");
    return Buffer.from(await r.arrayBuffer());
  };
  const { id } = await params;
  const { restaurants, dishes } = await getCatalog();
  const shop = restaurants.find((r) => r.id === id);
  if (!shop) return new Response(null, { status: 404 });
  const photo =
    shop.image ||
    dishes.find((d) => d.restaurant === id && d.image)?.image ||
    "";
  if (!photo.startsWith("/")) return usual();
  try {
    const [picture, logo] = await Promise.all([
      photo.startsWith("/api/images/")
        ? readImage(photo.split("/").at(-1)!)
        : file(photo),
      file("/yami.svg"),
    ]);
    if (!picture) return usual();
    const band = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="330" height="190"><rect width="330" height="190" rx="36" fill="#e4000d"/></svg>`,
    );
    const image = await sharp(picture)
      .rotate()
      .resize(WIDTH, HEIGHT, { fit: "cover" })
      .composite([
        { input: band, left: 40, top: HEIGHT - 230 },
        {
          input: await sharp(logo).resize({ width: 250 }).png().toBuffer(),
          left: 80,
          top: HEIGHT - 194,
        },
      ])
      .jpeg({ quality: 78 })
      .toBuffer();
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    });
  } catch {
    return usual();
  }
}
