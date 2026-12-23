import {
  checkCode,
  checkPassword,
  closeSession,
  createCode,
  grant,
  needsSetup,
  openSession,
  setPassword,
  setupMatches,
  underLimit,
  validPassword,
  type Account,
} from "../../../lib/accounts";
import { parsePhone } from "../../../lib/core";
import {
  clientIp,
  currentAccount,
  guestId,
  sessionToken,
  setSession,
} from "../../../lib/identity";
import { canSend, screenCodes } from "../../../lib/sms";
import { adoptOrders } from "../../../lib/store";
const view = (a: Account | null) =>
  Response.json(
    {
      account: a && { phone: a.phone, role: a.role, restaurant: a.restaurant },
      sms: canSend(),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
const SHORT = "Choisissez un mot de passe d’au moins 10 caractères.";
const isJson = (req: Request) =>
  !!req.headers.get("content-type")?.startsWith("application/json");
export async function GET() {
  return view(await currentAccount());
}
async function login(phone: string) {
  const { account, token } = await openSession(phone);
  await setSession(token);
  return account;
}
// { phone, password } : personnel. { phone } puis { phone, code } : client.
// { phone, password, setup } : premier administrateur.
export async function POST(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const input = await req.json().catch(() => null);
  const phone = parsePhone(input?.phone);
  if (!phone) return fail(400, "Numéro invalide : 8 chiffres attendus.");
  const ip = clientIp(req);
  if (!(await underLimit("login-ip:" + ip, 100, 15)))
    return fail(429, "Trop d’essais. Patientez 15 minutes.");
  if (input.setup !== undefined) {
    if (!(await needsSetup()) || !setupMatches(input.setup))
      return fail(403, "Lien d’installation invalide ou déjà utilisé.");
    if (!validPassword(input.password)) return fail(400, SHORT);
    await grant(phone, "admin", null, input.password);
    return view(await login(phone));
  }
  if (input.password !== undefined) {
    if (
      !(await underLimit("login:" + phone + ip, 10, 15)) ||
      !(await underLimit("login:" + phone, 50, 15))
    )
      return fail(429, "Trop d’essais. Patientez 15 minutes.");
    if (
      typeof input.password !== "string" ||
      input.password.length > 200 ||
      !(await checkPassword(phone, input.password))
    )
      return fail(401, "Numéro ou mot de passe incorrect.");
    return view(await login(phone));
  }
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
  const account = await login(phone);
  await adoptOrders(await guestId(), account.id);
  return view(account);
}
// Changement de mot de passe : ferme les autres sessions.
export async function PATCH(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const me = await currentAccount();
  if (!me || me.role === "client") return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (!validPassword(input?.password)) return fail(400, SHORT);
  if (!(await underLimit("password:" + me.id, 10, 15)))
    return fail(429, "Trop d’essais. Patientez 15 minutes.");
  if (
    typeof input.current !== "string" ||
    !(await checkPassword(me.phone, input.current))
  )
    return fail(401, "Mot de passe actuel incorrect.");
  await setPassword(me.id, input.password);
  return view(await login(me.phone));
}
export async function DELETE() {
  const token = await sessionToken();
  if (token) await closeSession(token);
  await setSession(null);
  return view(null);
}
