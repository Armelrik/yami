import { can } from "../../../lib/access";
import { customers } from "../../../lib/customers";
import { currentAccount } from "../../../lib/identity";
import { parseDay, report } from "../../../lib/reports";
import { earnings } from "../../../lib/earnings";
import { rounds } from "../../../lib/rounds";
import { stats } from "../../../lib/stats";
export async function GET(req: Request) {
  const me = await currentAccount();
  const params = new URL(req.url).searchParams,
    view = params.get("vue"),
    from = parseDay(params.get("du")),
    to = parseDay(params.get("au"));
  if (!me) return new Response(null, { status: 403 });
  if (view === "clients")
    return can(me, "admin")
      ? Response.json(await customers(), {
          headers: { "Cache-Control": "private, no-store" },
        })
      : new Response(null, { status: 403 });
  // Le restaurant ou le livreur vient du compte connecté, jamais de l'adresse.
  const read =
    me.role === "kitchen" && me.restaurant && view === "restaurant"
      ? earnings.bind(null, me.restaurant)
      : me.role === "courier" && view === "livreur"
        ? rounds.bind(null, me.id)
        : can(me, "admin")
          ? view === "stats"
            ? stats
            : report
          : null;
  if (!read) return new Response(null, { status: 403 });
  if (from === null || to === null || from > to)
    return Response.json({ error: "Période invalide." }, { status: 400 });
  return Response.json(await read(from, to), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
