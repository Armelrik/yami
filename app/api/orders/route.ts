import { cookies } from "next/headers";
import { randomBytes, createHash } from "node:crypto";
import { quote, restaurants } from "../../../lib/core";
import { can } from "../../../lib/access";
import { advance, confirmOrder, find, history, save } from "../../../lib/store";
import { current, moves, type Status } from "../../../lib/flow";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isJson = (req: Request) =>
  !!req.headers.get("content-type")?.startsWith("application/json");
async function demoClient() {
  const jar = await cookies();
  let token = jar.get("yami_demo")?.value;
  if (!token) {
    token = randomBytes(32).toString("hex");
    jar.set("yami_demo", token, {
      httpOnly: true,
      secure: process.env.VERCEL === "1",
      sameSite: "strict",
      maxAge: 86400 * 30,
      path: "/",
    });
  }
  return {
    role: "client" as const,
    id: createHash("sha256").update(token).digest("hex"),
  };
}
export async function GET() {
  const actor = await demoClient();
  if (!can(actor, "history", { owner: actor.id }))
    return new Response(null, { status: 403 });
  return Response.json(await history(actor.id), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const actor = await demoClient();
  if (!can(actor, "order")) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (typeof input?.id === "string" && uuid.test(input.id)) {
    return Response.json({ ok: await confirmOrder(actor.id, input.id) });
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
  await save(actor.id, order);
  return Response.json(order);
}
// Démo : le rôle se déduit de la transition et reste limité aux commandes du
// navigateur. En production, il devra venir d'un compte authentifié.
export async function PATCH(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const client = await demoClient();
  const input = await req.json().catch(() => null);
  const move =
    typeof input?.status === "string" && Object.hasOwn(moves, input.status)
      ? moves[input.status as Status]
      : undefined;
  if (!move || typeof input.id !== "string" || !uuid.test(input.id))
    return new Response(null, { status: 400 });
  const order = await find(client.id, input.id);
  if (!order) return new Response(null, { status: 404 });
  const actor = {
    role: move.role,
    id: client.id,
    restaurant: restaurants[input.restaurant],
  };
  if (
    !can(actor, move.action, {
      owner: client.id,
      courier: client.id,
      restaurant: restaurants[order.lines[0].restaurant],
    })
  )
    return new Response(null, { status: 403 });
  const event = { status: input.status as Status, at: Date.now() };
  if (
    current(order.events) !== move.from ||
    !(await advance(order.id, order.events.length + 1, event))
  )
    return new Response(null, { status: 409 });
  return Response.json({ ...order, events: [...order.events, event] });
}
