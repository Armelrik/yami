import {
  checkCode,
  closeSession,
  createCode,
  openSession,
  parsePhone,
  type Account,
} from "../../../lib/accounts";
import {
  currentAccount,
  guestId,
  sessionToken,
  setSession,
} from "../../../lib/identity";
import { canSend, screenCodes } from "../../../lib/sms";
import { adoptDrafts } from "../../../lib/store";
const view = (a: Account | null) =>
  Response.json(
    {
      account: a && { phone: a.phone, role: a.role, restaurant: a.restaurant },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
export async function GET() {
  return view(await currentAccount());
}
// { phone } envoie un code ; { phone, code } ouvre la session.
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const input = await req.json().catch(() => null);
  const phone = parsePhone(input?.phone);
  if (!phone) return fail(400, "Numéro invalide : 8 chiffres attendus.");
  if (!canSend())
    return fail(503, "La connexion par SMS n’est pas encore disponible.");
  if (input.code === undefined) {
    const code = await createCode(phone);
    if (!code)
      return fail(429, "Trop de demandes. Patientez avant un nouveau code.");
    return Response.json(screenCodes() ? { screenCode: code } : {});
  }
  if (typeof input.code !== "string" || !(await checkCode(phone, input.code)))
    return fail(401, "Code incorrect ou expiré.");
  const { account, token } = await openSession(phone);
  await adoptDrafts(await guestId(), account.id);
  await setSession(token);
  return view(account);
}
export async function DELETE() {
  const token = await sessionToken();
  if (token) await closeSession(token);
  await setSession(null);
  return view(null);
}
