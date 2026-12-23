import { zoneOf, type Order, type TrackedOrder } from "./core";
import type { OrderEvent, Status } from "./flow";
import type { Account } from "./accounts";
import { query } from "./db";
type Row = Record<string, unknown>;
const DAY = 86400000;
export const RETENTION_DAYS = 90;
const columns =
  "o.id,o.owner,o.restaurant,o.customer,o.phone,o.address,o.payload,o.confirmed";
const toOrder = (r: Row, steps: Row[]): TrackedOrder => ({
  ...JSON.parse(String(r.payload)),
  id: String(r.id),
  customer: String(r.customer),
  phone: String(r.phone),
  address: String(r.address),
  time: Number(r.confirmed),
  events: steps
    .filter((e) => e.order_id === r.id)
    .map((e) => ({ status: e.status as Status, at: Number(e.at) })),
});
export async function save(owner: string, o: Order) {
  const { id, customer, phone, address, time, ...payload } = o;
  await query(
    "INSERT INTO orders(id,owner,restaurant,customer,phone,address,payload,created) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      id,
      owner,
      o.lines[0].restaurant,
      customer,
      phone,
      address,
      JSON.stringify(payload),
      time,
    ],
  );
}
// Un devis vaut cinq minutes, même si l'heure de fermeture passe entre-temps,
// mais plus rien n'est accepté dès que le restaurant se ferme lui-même.
export async function confirmOrder(owner: string, id: string) {
  const now = Date.now();
  const rows = await query(
    `UPDATE orders SET confirmed=coalesce(confirmed,$1) WHERE owner=$2 AND id=$3 AND (confirmed IS NOT NULL OR (created>=$4
     AND EXISTS(SELECT 1 FROM restaurants r WHERE r.id=orders.restaurant AND r.is_open=1 AND r.archived=0))) RETURNING id`,
    [now, owner, id, now - 300000],
  );
  return rows.length > 0;
}
// Efface les devis abandonnés, puis les coordonnées des commandes anciennes.
export async function purge(now = Date.now()) {
  await query("DELETE FROM orders WHERE confirmed IS NULL AND created<$1", [
    now - DAY,
  ]);
  await query(
    "UPDATE orders SET customer='',phone='',address='' WHERE created<$1 AND phone<>''",
    [now - RETENTION_DAYS * DAY],
  );
  await query("DELETE FROM rate_limits WHERE expires<$1", [now]);
}
// À la connexion d'un client, les commandes du navigateur rejoignent son compte.
export async function adoptOrders(guest: string, account: string) {
  await query("UPDATE orders SET owner=$1 WHERE owner=$2", [account, guest]);
}
async function select(where: string, params: (string | number)[], end: string) {
  const [rows, steps] = await Promise.all([
    query(
      `SELECT ${columns},d.courier FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id WHERE o.confirmed IS NOT NULL AND ${where} ${end}`,
      params,
    ),
    query(
      `SELECT e.order_id,e.status,e.at FROM order_events e WHERE e.order_id IN (SELECT o.id FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id WHERE o.confirmed IS NOT NULL AND ${where} ${end}) ORDER BY e.step`,
      params,
    ),
  ]);
  return rows.map((r) => ({
    order: toOrder(r, steps),
    owner: String(r.owner),
    restaurant: String(r.restaurant),
    courier: (r.courier as string | null) ?? undefined,
  }));
}
export async function history(owner: string) {
  const found = await select(
    "o.owner=$1",
    [owner],
    "ORDER BY o.confirmed DESC LIMIT 30",
  );
  return found.map((f) => f.order);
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
    return found.map((f) => f.order);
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
    return found.map(({ order, courier }) =>
      courier === actor.id
        ? order
        : { ...order, address: zoneOf(order.address), customer: "", phone: "" },
    );
  }
  return [];
}
export async function find(id: string) {
  return (await select("o.id=$1", [id], "")).at(0);
}
// Le premier livreur obtient la commande ; un nouvel essai du même reste valide.
export async function takeDelivery(id: string, courier: string) {
  await query(
    "INSERT INTO deliveries(order_id,courier) VALUES($1,$2) ON CONFLICT DO NOTHING",
    [id, courier],
  );
  const rows = await query("SELECT courier FROM deliveries WHERE order_id=$1", [
    id,
  ]);
  return rows[0]?.courier === courier;
}
// La clé (order_id, step) arbitre deux transitions simultanées : une seule passe.
export async function advance(id: string, step: number, event: OrderEvent) {
  const rows = await query(
    "INSERT INTO order_events(order_id,step,status,at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING step",
    [id, step, event.status, event.at],
  );
  return rows.length > 0;
}
