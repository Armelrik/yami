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
  return {
    title: shop.name + " • Yami",
    description: shop.description || undefined,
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
