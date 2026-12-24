import { getSettings } from "../../lib/catalog";
import Footer from "../footer";
import Admin from "./admin";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Administration • Yami",
  manifest: "/admin.webmanifest",
  robots: { index: false },
};
export default async function Page() {
  return (
    <>
      <Admin />
      <Footer settings={await getSettings()} />
    </>
  );
}
