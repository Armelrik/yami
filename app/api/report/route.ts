import { can } from "../../../lib/access";
import { currentAccount } from "../../../lib/identity";
import { parseDay, report } from "../../../lib/reports";
import { earnings } from "../../../lib/earnings";
import { stats } from "../../../lib/stats";
export async function GET(req: Request) {
  const me = await currentAccount();
  const params = new URL(req.url).searchParams,
    // Le restaurant vient du compte connecté, jamais de l'adresse.
    own =
      me?.role === "kitchen" && params.get("vue") === "restaurant"
        ? me.restaurant
        : null;
  if (!me || (!own && !can(me, "admin")))
    return new Response(null, { status: 403 });
  const from = parseDay(params.get("du")),
    to = parseDay(params.get("au"));
  if (from === null || to === null || from > to)
    return Response.json({ error: "Période invalide." }, { status: 400 });
  const read = params.get("vue") === "stats" ? stats : report;
  return Response.json(await (own ? earnings(own, from, to) : read(from, to)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
