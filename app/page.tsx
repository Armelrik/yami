import { getCatalog } from "../lib/catalog";
import Footer from "./footer";
import Home from "./home";
export const dynamic = "force-dynamic";
export default async function Page() {
  const catalog = await getCatalog();
  return (
    <div className="home">
      <Home catalog={catalog} footer={<Footer settings={catalog.settings} />} />
    </div>
  );
}
