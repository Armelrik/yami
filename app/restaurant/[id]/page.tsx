import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getCatalog } from "../../../lib/catalog";
import { publicReviews } from "../../../lib/reviews";
import Footer from "../../footer";
import Home from "../../home";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => {
  const catalog = await getCatalog();
  return { catalog, shop: catalog.restaurants.find((r) => r.id === id) };
});
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shop } = await load((await params).id);
  if (!shop) return {};
  const title = shop.name + " • Yami",
    description =
      shop.description ||
      `Commandez chez ${shop.name}, livré chez vous à Ouagadougou.`;
  // L'adresse change avec la photo : l'ancien aperçu n'est pas resservi.
  const version = encodeURIComponent(shop.image.split("/").at(-1) ?? "");
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: "Yami",
      locale: "fr_FR",
      type: "website",
      url: "/restaurant/" + shop.id,
      images: [
        {
          url: `/api/apercu/${shop.id}?v=${version}`,
          width: 1200,
          height: 630,
        },
      ],
    },
  };
}
export default async function Page({ params }: Props) {
  const { catalog, shop } = await load((await params).id);
  if (!shop) notFound();
  return (
    <div className="home">
      <Home
        catalog={catalog}
        focus={shop.id}
        reviews={await publicReviews(shop.id)}
        footer={<Footer settings={catalog.settings} />}
      />
    </div>
  );
}
