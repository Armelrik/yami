import { quote, restaurants } from "../../../lib/core";
import { can } from "../../../lib/access";
import {
  advance,
  confirmOrder,
  find,
  history,
  save,
  staffQueue,
  takeDelivery,
} from "../../../lib/store";
import { current, moves, type Status } from "../../../lib/flow";
import { currentAccount, guestId } from "../../../lib/identity";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isJson = (req: Request) =>
  !!req.headers.get("content-type")?.startsWith("application/json");
const isStaff = (role?: string) => role === "kitchen" || role === "courier";
// Chacun agit en client sur ses propres commandes, le personnel compris.
async function identify() {
  const account = await currentAccount();
  const id = account?.id ?? (await guestId());
  return { account, client: { role: "client" as const, id } };
}
export async function GET(req: Request) {
  const { account, client } = await identify();
  const headers = { "Cache-Control": "private, no-store" };
  if (new URL(req.url).searchParams.get("vue") === "pro" && account)
    return isStaff(account.role)
      ? Response.json(await staffQueue(account), { headers })
      : new Response(null, { status: 403 });
  if (!can(client, "history", { owner: client.id }))
    return new Response(null, { status: 403 });
  return Response.json(await history(client.id), { headers });
}
export async function POST(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const { client } = await identify();
  if (!can(client, "order")) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (typeof input?.id === "string" && uuid.test(input.id)) {
    return Response.json({ ok: await confirmOrder(client.id, input.id) });
  }
  let order;
  try {
    if (
      typeof input.address !== "string" ||
      input.address.trim().length < 4 ||
      input.address.length > 250
    )
      throw Error();
    order = {
      ...quote(input.cart),
      id: crypto.randomUUID(),
      time: Date.now(),
      address: input.address,
    };
    if (!order.total) throw Error();
  } catch {
    return new Response(null, { status: 400 });
  }
  await save(client.id, order);
  return Response.json(order);
}
// Le personnel agit avec le rôle de son compte, sur les commandes de comptes.
// Un invité peut simuler tous les rôles, mais sur ses seules commandes.
export async function PATCH(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const { account, client } = await identify();
  const input = await req.json().catch(() => null);
  const status = input?.status as Status;
  const move =
    typeof status === "string" && Object.hasOwn(moves, status)
      ? moves[status]
      : undefined;
  if (!move || typeof input.id !== "string" || !uuid.test(input.id))
    return new Response(null, { status: 400 });
  const found = await find(input.id);
  const own = found?.owner === client.id;
  const working = !!account && isStaff(account.role) && move.role !== "client";
  if (!found || !(working ? found.byAccount : own))
    return new Response(null, { status: 404 });
  const { order } = found;
  const simulated = !account;
  const actor =
    move.role === "client"
      ? client
      : simulated
        ? {
            role: move.role,
            id: client.id,
            restaurant: restaurants[input.restaurant],
          }
        : {
            role: account.role,
            id: account.id,
            restaurant: restaurants[account.restaurant ?? -1],
          };
  if (
    !can(actor, move.action, {
      owner: found.owner,
      courier: simulated ? client.id : found.courier,
      restaurant: restaurants[order.lines[0].restaurant],
    })
  )
    return new Response(null, { status: 403 });
  if (
    current(order.events) !== move.from ||
    (working &&
      move.action === "take" &&
      !(await takeDelivery(order.id, account.id))) ||
    !(await advance(order.id, order.events.length + 1, {
      status,
      at: Date.now(),
    }))
  )
    return new Response(null, { status: 409 });
  return Response.json({ ok: true });
}
