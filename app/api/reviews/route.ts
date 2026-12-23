import { can } from "../../../lib/access";
import { current } from "../../../lib/flow";
import { currentAccount, guestId } from "../../../lib/identity";
import { addReview } from "../../../lib/reviews";
import { find } from "../../../lib/store";
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const input = await req.json().catch(() => null);
  const comment =
    typeof input?.comment === "string" ? input.comment.trim() : "";
  if (typeof input?.id !== "string" || input.id.length > 40)
    return fail(400, "Demande invalide.");
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
    return fail(400, "Choisissez une note de 1 à 5 étoiles.");
  if (comment.length > 500)
    return fail(400, "Commentaire trop long : 500 caractères au maximum.");
  const id = (await currentAccount())?.id ?? (await guestId());
  const found = await find(input.id);
  if (!found || !can({ role: "client", id }, "history", found))
    return fail(404, "Commande introuvable.");
  if (current(found.order.events) !== "livree")
    return fail(409, "Vous pourrez donner votre avis après la livraison.");
  if (!(await addReview(input.id, found.restaurant, input.rating, comment)))
    return fail(409, "Vous avez déjà noté cette commande.");
  return Response.json({ ok: true });
}
