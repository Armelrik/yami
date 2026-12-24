import "@fontsource-variable/nunito-sans";
import "./style.css";
export const metadata = {
  title: "Yami • Livraison de repas à Ouaga",
  description:
    "Commandez vos plats préférés auprès des restaurants de Ouagadougou, livrés chez vous et payés en espèces.",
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
