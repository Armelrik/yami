import { underLimit } from "../../../lib/accounts";
import { currentAccount, sessionToken } from "../../../lib/identity";
import {
  parseSubscription,
  pushKeys,
  subscribe,
  testDevice,
  unsubscribe,
} from "../../../lib/push";
import { canDelay, sendAt } from "../../../lib/queue";
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
async function staff() {
  const me = await currentAccount();
  return me && me.role !== "client" ? me : null;
}
export async function GET() {
  if (!(await staff())) return new Response(null, { status: 403 });
  return Response.json({ key: (await pushKeys()).publicKey });
}
// { subscription } : enregistre l'appareil. { test: adresse } : envoi d'essai,
// une minute plus tard avec { delay: true }, par le même chemin que les rappels.
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const me = await staff(),
    token = await sessionToken();
  if (!me || !token) return new Response(null, { status: 403 });
  if (!(await underLimit("push:" + me.id, 60, 60)))
    return fail(429, "Trop d’essais. Réessayez dans une heure.");
  const input = await req.json().catch(() => null);
  if (typeof input?.test === "string" && input.delay === true) {
    if (!canDelay()) return fail(503, "Essai différé indisponible ici.");
    try {
      await sendAt(
        Date.now() + 60000,
        { kind: "essai", account: me.id, role: me.role, endpoint: input.test },
        crypto.randomUUID(),
      );
    } catch (e) {
      console.error("Essai non programmé", (e as Error).name);
      return fail(502, "Essai impossible pour le moment. Réessayez.");
    }
    return Response.json({ ok: true });
  }
  if (typeof input?.test === "string")
    return (await testDevice(me, input.test))
      ? Response.json({ ok: true })
      : fail(502, "Envoi impossible. Désactivez puis réactivez.");
  const device = parseSubscription(input?.subscription);
  if (!device) return fail(400, "Cet appareil n’est pas pris en charge.");
  await subscribe(me.id, token, device);
  return Response.json({ ok: true });
}
export async function DELETE(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const me = await staff();
  if (!me) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (typeof input?.endpoint !== "string")
    return fail(400, "Demande invalide.");
  await unsubscribe(me.id, input.endpoint);
  return Response.json({ ok: true });
}
