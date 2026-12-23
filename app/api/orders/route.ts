import { cookies } from "next/headers";
import { randomBytes, createHash } from "node:crypto";
import { quote } from "../../../lib/core";
import { can } from "../../../lib/access";
import { history, save, confirmOrder } from "../../../lib/store";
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
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const actor = await demoClient();
  if (!can(actor, "order")) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (
    typeof input?.id === "string" &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(input.id)
  ) {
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
