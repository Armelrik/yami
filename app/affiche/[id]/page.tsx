import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { renderSVG } from "uqr";
import { getCatalog } from "../../../lib/catalog";
import { isSample } from "../../../lib/launch";
import Shell from "../../shell";
import Poster from "../poster";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Affichette • Yami",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const shop = (await getCatalog()).restaurants.find((r) => r.id === id);
  if (!shop) notFound();
  // Une affichette imprimée doit toujours mener au site officiel.
  const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const host = live ?? (await headers()).get("host") ?? "localhost:3000";
  const url = `${live ? "https" : "http"}://${host}/restaurant/${shop.id}`;
  return (
    <Shell title="Affichette">
      <Poster
        name={shop.name}
        host={host}
        sample={isSample(shop)}
        code={renderSVG(url, { ecc: "M", border: 0, blackColor: "#00290b" })}
      />
    </Shell>
  );
}
