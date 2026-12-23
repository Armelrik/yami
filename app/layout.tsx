import "@fontsource-variable/nunito-sans";
import "./style.css";
export const metadata = {
  title: "Yami • Livraison de repas à Ouaga",
  icons: { icon: "/yami.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
