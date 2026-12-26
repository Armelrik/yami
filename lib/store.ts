import { zoneOf, type Order, type Rider, type TrackedOrder } from "./core";
import { current, type OrderEvent, type Status } from "./flow";
import type { Account } from "./accounts";
import { query } from "./db";
import { commission } from "./commissions";
import { progress } from "./loyalty";
import { payTable } from "./pay";
import { claimPromo, releasePromo } from "./promos";
type Row = Record<string, unknown>;
const DAY = 86400000;
export const RETENTION_DAYS = 90;
const columns =
  "o.id,o.owner,o.restaurant,o.customer,o.phone,o.address,o.note,o.payload,o.confirmed";
const toOrder = (r: Row, steps: Row[]): TrackedOrder => ({
  ...JSON.parse(String(r.payload)),
  id: String(r.id),
  customer: String(r.customer),
  phone: String(r.phone),
  address: String(r.address),
  note: String(r.note ?? "") || undefined,
  time: Number(r.confirmed),
  events: steps
    .filter((e) => e.order_id === r.id)
    .map((e) => ({
      status: e.status as Status,
      at: Number(e.at),
      ...(e.ready ? { ready: Number(e.ready) } : {}),
    })),
});
// La commission est figée ici, dans sa propre colonne : ni le client ni la
// cuisine ne la reçoivent, et un nouveau taux ne change pas les comptes passés.
export async function save(owner: string, o: Order) {
  const { id, customer, phone, address, note, time, ...payload } = o;
  await query(
    "INSERT INTO orders(id,owner,restaurant,customer,phone,address,payload,created,commission,total,dishes,note,loyalty) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
    [
      id,
      owner,
      o.lines[0].restaurant,
      customer,
      phone,
      address,
      JSON.stringify(payload),
      time,
      await commission(o.lines[0].restaurant, o.subtotal),
      o.total,
      o.subtotal,
      note ?? "",
      Number(!!o.loyalty),
    ],
  );
}
// Un devis vaut cinq minutes, même si l'heure de fermeture passe entre-temps,
// mais plus rien n'est accepté dès que le restaurant se ferme lui-même.
export async function confirmOrder(owner: string, id: string) {
  const now = Date.now();
  const [order] = await query(
    "SELECT phone,payload,confirmed,loyalty FROM orders WHERE owner=$1 AND id=$2",
    [owner, id],
  );
  if (!order) return "expired";
  // L'avantage a pu servir sur une autre commande depuis ce devis.
  // Son rang, unique par client, est pris avec la confirmation : deux onglets
  // ne peuvent pas l'obtenir ensemble.
  let gift: number | null = null;
  const confirmed = async () =>
    (
      await query(
        "SELECT 1 AS x FROM orders WHERE id=$1 AND owner=$2 AND confirmed IS NOT NULL",
        [id, owner],
      )
    ).length > 0;
  if (Number(order.loyalty) && !order.confirmed) {
    const [{ last }] = await query(
      "SELECT coalesce(max(gift),0) AS last FROM orders WHERE owner=$1",
      [owner],
    );
    gift = Number(last) + 1;
    if (!(await progress(owner))?.ready)
      return (await confirmed()) ? "ok" : "loyalty";
  }
  const { promo } = JSON.parse(String(order.payload));
  if (
    promo &&
    !order.confirmed &&
    !(await claimPromo(promo, String(order.phone), id))
  )
    return "promo";
  let rows: Row[];
  try {
    rows = await query(
      `UPDATE orders SET gift=CASE WHEN confirmed IS NULL THEN $5 ELSE gift END,confirmed=coalesce(confirmed,$1) WHERE owner=$2 AND id=$3 AND (confirmed IS NOT NULL OR (created>=$4
     AND EXISTS(SELECT 1 FROM restaurants r WHERE r.id=orders.restaurant AND r.is_open=1 AND r.archived=0))) RETURNING id`,
      [now, owner, id, now - 300000, gift],
    );
  } catch (e) {
    if (!gift || !/unique/i.test((e as Error).message)) throw e;
    return (await confirmed()) ? "ok" : "loyalty";
  }
  if (rows.length) return "ok";
  if (promo) await releasePromo(id);
  return "expired";
}
// Efface les devis abandonnés, puis les coordonnées des commandes anciennes.
export async function purge(now = Date.now()) {
  await query("DELETE FROM orders WHERE confirmed IS NULL AND created<$1", [
    now - DAY,
  ]);
  await query(
    "UPDATE orders SET customer='',phone='',address='',note='' WHERE created<$1 AND phone<>''",
    [now - RETENTION_DAYS * DAY],
  );
  await query(
    "UPDATE promo_uses SET phone=order_id WHERE phone<>order_id AND order_id IN (SELECT id FROM orders WHERE created<$1)",
    [now - RETENTION_DAYS * DAY],
  );
  await query("DELETE FROM rate_limits WHERE expires<$1", [now]);
  // Le lien est renouvelé à chaque visite, comme le cookie de 30 jours.
  await query("DELETE FROM client_devices WHERE created<$1", [now - 30 * DAY]);
}
// À la connexion d'un client, les commandes du navigateur rejoignent son compte.
export async function adoptOrders(guest: string, account: string) {
  for (const table of ["orders", "client_devices"])
    await query(
      `UPDATE ${table} SET owner=$1${table === "orders" ? ",gift=NULL" : ""} WHERE owner=$2`,
      [account, guest],
    );
}
async function select(where: string, params: (string | number)[], end: string) {
  const rows = await query(
    `SELECT ${columns},d.courier,d.pay,a.phone AS rider,s.name AS rider_name FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id
     LEFT JOIN accounts a ON a.id=d.courier AND a.role='courier' LEFT JOIN staff_access s ON s.account_id=a.id WHERE o.confirmed IS NOT NULL AND ${where} ${end}`,
    params,
  );
  if (!rows.length) return [];
  // Lues ensuite, et pour ces commandes seules : aucune ne peut arriver sans
  // l'étape qui vient de la faire entrer dans la liste.
  const steps = await query(
    `SELECT order_id,status,at,ready FROM order_events WHERE order_id IN (${rows.map((_, n) => "$" + (n + 1)).join(",")}) ORDER BY step`,
    rows.map((r) => String(r.id)),
  );
  return rows.map((r) => ({
    order: toOrder(r, steps),
    owner: String(r.owner),
    restaurant: String(r.restaurant),
    courier: (r.courier as string | null) ?? undefined,
    pay: Number(r.pay ?? 0),
    rider: r.rider
      ? ({
          name: String(r.rider_name ?? ""),
          phone: String(r.rider),
        } satisfies Rider)
      : undefined,
  }));
}
export async function history(owner: string) {
  const [found, ratings] = await Promise.all([
    select("o.owner=$1", [owner], "ORDER BY o.confirmed DESC LIMIT 30"),
    query(
      "SELECT v.order_id,v.rating FROM reviews v JOIN orders o ON o.id=v.order_id WHERE o.owner=$1",
      [owner],
    ),
  ]);
  return found.map(({ order: known, rider }) => {
    // Le numéro du livreur disparaît dès que la commande est livrée.
    const order =
      rider && current(known.events) === "en_route"
        ? { ...known, rider }
        : known;
    const review = ratings.find((r) => r.order_id === order.id);
    return review ? { ...order, rating: Number(review.rating) } : order;
  });
}
const has = (status: string) =>
  `EXISTS(SELECT 1 FROM order_events x WHERE x.order_id=o.id AND x.status IN (${status}))`;
// Chacun reçoit le strict nécessaire : la cuisine peut appeler le client mais
// ne voit que son quartier ; le livreur a les coordonnées après prise en charge.
export async function staffQueue(actor: Account): Promise<TrackedOrder[]> {
  const oldest = "ORDER BY o.confirmed LIMIT 100";
  if (actor.role === "admin") {
    const found = await select(
      "1=1",
      [],
      "ORDER BY o.confirmed DESC LIMIT 100",
    );
    return found.map(({ order, rider }) =>
      rider ? { ...order, rider } : order,
    );
  }
  if (actor.role === "kitchen" && actor.restaurant) {
    const found = await select(
      `o.restaurant=$1 AND NOT ${has("'prete','refusee','annulee'")}`,
      [actor.restaurant],
      oldest,
    );
    return found.map(({ order }) => ({
      ...order,
      address: zoneOf(order.address),
    }));
  }
  if (actor.role === "courier") {
    const found = await select(
      `${has("'prete'")} AND NOT ${has("'livree','annulee'")} AND (d.courier IS NULL OR d.courier=$1)`,
      [actor.id],
      oldest,
    );
    // Le livreur voit son gain avant de prendre la course, puis le montant figé.
    const payFor = await payTable();
    return found.map(({ order, courier, pay }) =>
      courier === actor.id
        ? { ...order, pay, note: undefined }
        : {
            ...order,
            pay: payFor(order.address),
            note: undefined,
            address: zoneOf(order.address),
            customer: "",
            phone: "",
          },
    );
  }
  return [];
}
export async function find(id: string) {
  return (await select("o.id=$1", [id], "")).at(0);
}
// Le premier livreur obtient la commande ; un nouvel essai du même reste valide.
// Son montant est figé ici. Un administrateur qui livre n'est pas rémunéré.
export async function takeDelivery(id: string, courier: string) {
  const [[order], payFor] = await Promise.all([
    query("SELECT address FROM orders WHERE id=$1", [id]),
    payTable(),
  ]);
  await query(
    `INSERT INTO deliveries(order_id,courier,pay)
     VALUES($1,$2,CASE WHEN EXISTS(SELECT 1 FROM accounts WHERE id=$2 AND role='courier') THEN $3 ELSE 0 END) ON CONFLICT DO NOTHING`,
    [id, courier, payFor(String(order?.address ?? ""))],
  );
  const rows = await query("SELECT courier FROM deliveries WHERE order_id=$1", [
    id,
  ]);
  return rows[0]?.courier === courier;
}
// La clé (order_id, step) arbitre deux transitions simultanées : une seule passe.
// Ne change l'heure que si elle est encore celle vue à l'écran : deux appuis ou
// deux appareils n'ajoutent pas deux délais.
export async function postpone(id: string, seen: number, ready: number) {
  const rows = await query(
    `UPDATE order_events SET ready=$1 WHERE order_id=$2 AND status='acceptee' AND coalesce(ready,0)=$3
     AND NOT EXISTS(SELECT 1 FROM order_events x WHERE x.order_id=$2 AND x.step>order_events.step) RETURNING step`,
    [ready, id, seen],
  );
  return rows.length > 0;
}
export async function advance(id: string, step: number, event: OrderEvent) {
  const rows = await query(
    "INSERT INTO order_events(order_id,step,status,at,ready) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING step",
    [id, step, event.status, event.at, event.ready ?? null],
  );
  // Une commande qui n'aboutit pas rend son code promo.
  if (rows.length && (event.status === "refusee" || event.status === "annulee"))
    await releasePromo(id);
  return rows.length > 0;
}
