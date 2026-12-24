import { underLimit } from "../../../lib/accounts";
import { clientIp, currentAccount, guestId } from "../../../lib/identity";
import {
  follow,
  parseSubscription,
  pushKeys,
  unfollow,
} from "../../../lib/push";
import { history } from "../../../lib/store";
const isJson = (req: Request) =>
  !!req.headers.get("content-type")?.startsWith("application/json");
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
const owner = async () => (await currentAccount())?.id ?? (await guestId());
export async function GET() {
  return Response.json({ key: (await pushKeys()).publicKey });
}
// Réservé à qui a déjà une commande confirmée.
export async function POST(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  if (!(await underLimit("suivi-ip:" + clientIp(req), 300, 60)))
    return fail(429, "Trop de demandes. Réessayez dans une heure.");
  const id = await owner();
  if (!(await history(id)).length)
    return fail(403, "Passez d’abord une commande.");
  const input = await req.json().catch(() => null);
  const device = parseSubscription(input?.subscription);
  if (!device) return fail(400, "Cet appareil n’est pas pris en charge.");
  await follow(id, device);
  return Response.json({ ok: true });
}
export async function DELETE(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const input = await req.json().catch(() => null);
  if (typeof input?.endpoint !== "string")
    return fail(400, "Demande invalide.");
  await unfollow(await owner(), input.endpoint);
  return Response.json({ ok: true });
}
