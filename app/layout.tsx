import "@fontsource-variable/nunito-sans";
import "./style.css";
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const title = "Yami • Livraison de repas à Ouaga",
  description =
    "Commandez vos plats préférés auprès des restaurants de Ouagadougou, livrés chez vous et payés en espèces.";
export const metadata = {
  metadataBase: new URL(host ? "https://" + host : "http://localhost:3000"),
  title,
  description,
  openGraph: {
    title,
    description,
    siteName: "Yami",
    locale: "fr_FR",
    type: "website",
    images: [{ url: "/apercu.jpg", width: 1200, height: 630 }],
  },
  icons: { icon: "/yami.svg", apple: "/icon-192.png" },
  manifest: "/yami.webmanifest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
