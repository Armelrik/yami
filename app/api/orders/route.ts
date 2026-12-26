import { after } from "next/server";
import {
  benefit,
  missing,
  money,
  parseCode,
  parsePhone,
  quote,
} from "../../../lib/core";
import { can } from "../../../lib/access";
import { progress } from "../../../lib/loyalty";
import { getCatalog } from "../../../lib/catalog";
import { underLimit } from "../../../lib/accounts";
import { checkPromo } from "../../../lib/promos";
import {
  advance,
  confirmOrder,
  find,
  history,
  purge,
  save,
  postpone,
  staffQueue,
  takeDelivery,
} from "../../../lib/store";
import { announce, tellClient } from "../../../lib/push";
import {
  allowed,
  current,
  delays,
  postponed,
  moves,
  type Status,
} from "../../../lib/flow";
import { bookable, readyFor, validSlot } from "../../../lib/later";
import { sendAt } from "../../../lib/queue";
import { nextReminder } from "../../../lib/reminders";
import { clientIp, currentAccount, guestId } from "../../../lib/identity";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const isJson = (req: Request) =>
  !!req.headers.get("content-type")?.startsWith("application/json");
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
// Chacun est client de ses propres commandes, le personnel compris.
async function identify() {
  const account = await currentAccount();
  const id = account?.id ?? (await guestId());
  return { account, client: { role: "client" as const, id } };
}
// Part après la réponse : une panne d'envoi ne bloque jamais une commande.
const notify = (id: string, status: Status, actor?: string, byClient = false) =>
  after(async () => {
    try {
      const found = await find(id);
      if (found)
        await Promise.all([
          announce(found, status, actor),
          !byClient && tellClient(found, status),
        ]);
    } catch {
      console.error("Notifications indisponibles");
    }
  });
// Programme le rappel utile à cette étape : une panne ne bloque pas la commande.
const plan = (id: string) =>
  after(async () => {
    try {
      const found = await find(id);
      if (!found) return;
      const shop = (await getCatalog()).restaurants.find(
        (r) => r.id === found.restaurant,
      );
      const next = nextReminder(found.order, shop?.hours ?? "");
      if (next) await sendAt(next.at, { kind: next.kind, id }, next.kind + id);
    } catch (e) {
      console.error("Rappel non programmé", (e as Error).name);
    }
  });
export async function GET(req: Request) {
  const { account, client } = await identify();
  const headers = { "Cache-Control": "private, no-store" };
  const view = new URL(req.url).searchParams.get("vue");
  if (view === "fidelite")
    return Response.json(await progress(client.id), { headers });
  if (view === "pro")
    return account && account.role !== "client"
      ? Response.json(await staffQueue(account), { headers })
      : new Response(null, { status: 403 });
  return Response.json(await history(client.id), { headers });
}
export async function POST(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const { client } = await identify();
  const input = await req.json().catch(() => null);
  if (!input) return fail(400, "Demande invalide.");
  if (typeof input.id === "string" && uuid.test(input.id)) {
    // Un nouvel essai après une coupure ne prévient pas deux fois.
    const known = await find(input.id);
    const result = await confirmOrder(client.id, input.id);
    if (result === "promo")
      return fail(
        409,
        "Ce code promo vient d’être épuisé ou utilisé avec ce numéro. Revenez au panier.",
      );
    if (result === "loyalty")
      return fail(
        409,
        "Votre avantage fidélité a déjà servi. Revenez au panier.",
      );
    if (result === "ok") {
      await purge();
      if (!known) {
        notify(input.id, "recue");
        plan(input.id);
      }
    }
    return Response.json({ ok: result === "ok" });
  }
  const phone = parsePhone(input.phone);
  const customer =
    typeof input.customer === "string" ? input.customer.trim() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  if (!phone) return fail(400, "Téléphone invalide : 8 chiffres attendus.");
  if (customer.length < 2 || customer.length > 80)
    return fail(400, "Indiquez votre nom.");
  if (address.length < 4 || address.length > 250)
    return fail(400, "Précisez l’adresse de livraison.");
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 140)
    return fail(400, "Précision trop longue : 140 caractères au maximum.");
  // Limite par IP large : de nombreux mobiles partagent la même adresse.
  if (
    !(await underLimit("order-phone:" + phone, 10, 60)) ||
    !(await underLimit("order-ip:" + clientIp(req), 100, 60))
  )
    return fail(429, "Trop de demandes. Réessayez dans une heure.");
  const catalog = await getCatalog();
  // Le quartier fixe le prix : il doit faire partie de ceux livrés.
  const zone = address.split(" · ")[0];
  if (!catalog.settings.zones.includes(zone))
    return fail(
      409,
      "Nous ne livrons plus ce quartier. Choisissez-en un autre.",
    );
  let bill: ReturnType<typeof quote>;
  try {
    bill = quote(input.cart, catalog, [], zone);
    if (!bill.lines.length) throw Error();
  } catch {
    return fail(409, "Un plat n’est plus disponible. Actualisez la page.");
  }
  if (missing(catalog.settings, bill.subtotal))
    return fail(
      409,
      `Le minimum de commande est de ${money(catalog.settings.minimum)} de plats.`,
    );
  const shop = catalog.restaurants.find(
    (r) => r.id === bill.lines[0].restaurant,
  )!;
  const wanted = input.wanted || undefined;
  if (wanted) {
    if (!shop.enabled)
      return fail(409, shop.name + " est fermé pour le moment.");
    if (!validSlot(shop.hours, wanted))
      return fail(
        409,
        "Cette heure n’est plus possible. Choisissez-en une autre.",
      );
  } else if (!shop.open)
    return fail(
      409,
      bookable(shop)
        ? shop.name + " n’est pas encore ouvert. Choisissez une heure."
        : shop.name + " est fermé pour le moment.",
    );
  const promo = input.promo ? parseCode(input.promo) : undefined;
  if (promo === null) return fail(400, "Ce code promo n’est pas valable.");
  if (promo) {
    const offer = await checkPromo(promo, phone, bill.subtotal);
    if (typeof offer === "string") return fail(409, offer);
    bill = quote(input.cart, catalog, [offer], zone);
  }
  // L'avantage fidélité ne se cumule pas : avec un code, il reste disponible.
  const gift = promo ? null : await progress(client.id);
  if (gift?.ready) bill = quote(input.cart, catalog, [benefit(gift)], zone);
  const order = {
    ...bill,
    promo,
    loyalty: gift?.ready || undefined,
    note: note || undefined,
    wanted,
    restaurantName: shop.name,
    id: crypto.randomUUID(),
    time: Date.now(),
    customer,
    phone,
    address,
  };
  await save(client.id, order);
  return Response.json(order);
}
// { id, later } : dix minutes de plus ; later est l'heure affichée, 0 sans heure.
async function delay(
  { id, later }: { id: unknown; later: unknown },
  account: Awaited<ReturnType<typeof currentAccount>>,
) {
  if (typeof id !== "string" || !uuid.test(id) || !Number.isSafeInteger(later))
    return new Response(null, { status: 400 });
  const found = await find(id);
  if (!found) return new Response(null, { status: 404 });
  if (!account || !can(account, "prepare", found))
    return new Response(null, { status: 403 });
  const ready = postponed(found.order.events, Date.now(), found.order.wanted);
  if (!ready) return fail(409, "Le délai ne peut plus être allongé.");
  if (!(await postpone(id, later as number, ready)))
    return new Response(null, { status: 409 });
  after(async () => {
    try {
      const fresh = await find(id);
      if (fresh) await tellClient(fresh, "retard");
    } catch {
      console.error("Notifications indisponibles");
    }
  });
  return Response.json({ ok: true });
}
export async function PATCH(req: Request) {
  if (!isJson(req)) return new Response(null, { status: 415 });
  const { account, client } = await identify();
  const input = await req.json().catch(() => null);
  if (input?.later !== undefined) return delay(input, account);
  const status = input?.status as Status;
  const move =
    typeof status === "string" && Object.hasOwn(moves, status)
      ? moves[status]
      : undefined;
  if (!move || typeof input.id !== "string" || !uuid.test(input.id))
    return new Response(null, { status: 400 });
  // Un écran resté ouvert sur l'ancienne version accepte sans donner de délai.
  const { minutes } = input;
  if (
    minutes !== undefined &&
    (status !== "acceptee" || !delays.includes(minutes))
  )
    return new Response(null, { status: 400 });
  const found = await find(input.id);
  const staff = account && account.role !== "client" ? account : null;
  if (!found || (!staff && found.owner !== client.id))
    return new Response(null, { status: 404 });
  // Le personnel non administrateur annule ses achats en tant que client.
  const actor =
    staff && (move.role !== "client" || staff.role === "admin")
      ? staff
      : client;
  if (!can(actor, move.action, found))
    return new Response(null, { status: 403 });
  const now = Date.now(),
    { wanted } = found.order;
  if (
    !allowed(actor.role, current(found.order.events), status) ||
    (move.action === "take" && !(await takeDelivery(input.id, actor.id))) ||
    !(await advance(input.id, found.order.events.length + 1, {
      status,
      at: now,
      ready:
        status === "acceptee" && wanted
          ? readyFor(wanted, now)
          : minutes && now + minutes * 60000,
    }))
  )
    return new Response(null, { status: 409 });
  notify(input.id, status, account?.id, actor === client);
  if (status === "acceptee") plan(input.id);
  return Response.json({ ok: true });
}
