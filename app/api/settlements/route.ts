import { can } from "../../../lib/access";
import { currentAccount } from "../../../lib/identity";
import {
  balances,
  cancelSettlement,
  listSettlements,
  settle,
} from "../../../lib/settlements";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
async function admin() {
  const me = await currentAccount();
  return me && can(me, "admin") ? me : null;
}
export async function GET() {
  if (!(await admin())) return new Response(null, { status: 403 });
  const [open, moves] = await Promise.all([balances(), listSettlements()]);
  return Response.json(
    { balances: open, moves },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const me = await admin();
  if (!me) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (typeof input?.id !== "string" || !uuid.test(input.id))
    return fail(400, "Demande invalide.");
  if (input.cancel === true) {
    await cancelSettlement(input.id);
    return Response.json({ ok: true });
  }
  const { id, kind, target, amount } = input,
    note = typeof input.note === "string" ? input.note.trim() : "";
  if (
    (kind !== "courier" && kind !== "restaurant") ||
    typeof target !== "string"
  )
    return fail(400, "Demande invalide.");
  if (!Number.isInteger(amount) || amount < 1 || amount > 100000000)
    return fail(400, "Montant invalide.");
  if (note.length > 100)
    return fail(400, "Note trop longue : 100 caractères au maximum.");
  if (!(await settle({ id, kind, target, amount, note, author: me.id })))
    return fail(409, "Le montant dépasse le solde. Vérifiez la somme.");
  return Response.json({ ok: true });
}
