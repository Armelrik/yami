import { getSettings } from "../../lib/catalog";
import Footer from "../footer";
import Pro from "./pro";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Espace pro • Yami",
  manifest: "/pro.webmanifest",
  robots: { index: false },
};
export default async function Page() {
  return (
    <>
      <Pro />
      <Footer settings={await getSettings()} />
    </>
  );
}
