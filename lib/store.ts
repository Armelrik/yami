import type { Order, StaffOrder, TrackedOrder } from "./core";
import type { OrderEvent, Status } from "./flow";
import type { Account } from "./accounts";
import { query } from "./db";
type Row = Record<string, unknown>;
const toOrder = (r: Row, steps: Row[]): TrackedOrder => ({
  ...(typeof r.payload === "string"
    ? JSON.parse(r.payload)
    : (r.payload as Order)),
  time: Number(r.confirmed),
  events: steps
    .filter((e) => e.order_id === r.id)
    .map((e) => ({ status: e.status as Status, at: Number(e.at) })),
});
export async function save(owner: string, o: Order) {
  await query(
    "INSERT INTO demo_orders(id,owner,payload,created) VALUES($1,$2,$3,$4)",
    [o.id, owner, JSON.stringify(o), o.time],
  );
}
export async function confirmOrder(owner: string, id: string) {
  const now = Date.now();
  const rows = await query(
    "UPDATE demo_orders SET confirmed=coalesce(confirmed,$1) WHERE owner=$2 AND id=$3 AND (confirmed IS NOT NULL OR created>=$4) RETURNING id",
    [now, owner, id, now - 300000],
  );
  return rows.length > 0;
}
// À la connexion, seul un devis en cours suit le client : les simulations
// d'invité ne doivent jamais arriver chez un vrai restaurant.
export async function adoptDrafts(guest: string, account: string) {
  await query(
    "UPDATE demo_orders SET owner=$1 WHERE owner=$2 AND confirmed IS NULL",
    [account, guest],
  );
}
export async function history(owner: string): Promise<TrackedOrder[]> {
  const [rows, steps] = await Promise.all([
    query(
      "SELECT id,payload,confirmed FROM demo_orders WHERE owner=$1 AND confirmed IS NOT NULL ORDER BY confirmed DESC LIMIT 30",
      [owner],
    ),
    query(
      "SELECT e.order_id,e.status,e.at FROM demo_events e JOIN demo_orders o ON o.id=e.order_id WHERE o.owner=$1 ORDER BY e.step",
      [owner],
    ),
  ]);
  return rows.map((r) => toOrder(r, steps));
}
const has = (status: string) =>
  `EXISTS(SELECT 1 FROM demo_events x WHERE x.order_id=o.id AND x.status IN (${status}))`;
// Commandes de comptes clients à traiter par un membre du personnel, avec le
// strict nécessaire : ni adresse ni téléphone en cuisine, quartier seul avant
// la prise en charge par le livreur.
export async function staffQueue(actor: Account): Promise<StaffOrder[]> {
  const from =
    "FROM demo_orders o JOIN accounts a ON a.id=o.owner LEFT JOIN demo_deliveries d ON d.order_id=o.id WHERE o.confirmed IS NOT NULL AND ";
  let where: string, params: (string | number)[];
  if (actor.role === "kitchen" && actor.restaurant !== null) {
    where = `CAST(o.payload->'lines'->0->>'restaurant' AS integer)=$1 AND NOT ${has("'prete','refusee','annulee'")}`;
    params = [actor.restaurant];
  } else if (actor.role === "courier") {
    where = `${has("'prete'")} AND NOT ${has("'livree'")} AND (d.courier IS NULL OR d.courier=$1)`;
    params = [actor.id];
  } else return [];
  const [rows, steps] = await Promise.all([
    query(
      `SELECT o.id,o.payload,o.confirmed,a.phone,d.courier ${from}${where} ORDER BY o.confirmed LIMIT 100`,
      params,
    ),
    query(
      `SELECT e.order_id,e.status,e.at FROM demo_events e WHERE e.order_id IN (SELECT o.id ${from}${where}) ORDER BY e.step`,
      params,
    ),
  ]);
  return rows.map((r) => {
    const { address, ...order } = toOrder(r, steps);
    if (actor.role === "kitchen") return order;
    return r.courier === actor.id
      ? { ...order, address, phone: String(r.phone) }
      : { ...order, address: address.split(" · ")[0] };
  });
}
export async function find(id: string) {
  const [rows, steps] = await Promise.all([
    query(
      "SELECT o.id,o.owner,o.payload,o.confirmed,a.id AS account,d.courier FROM demo_orders o LEFT JOIN accounts a ON a.id=o.owner LEFT JOIN demo_deliveries d ON d.order_id=o.id WHERE o.id=$1 AND o.confirmed IS NOT NULL",
      [id],
    ),
    query(
      "SELECT order_id,status,at FROM demo_events WHERE order_id=$1 ORDER BY step",
      [id],
    ),
  ]);
  const r = rows[0];
  if (!r) return;
  return {
    order: toOrder(r, steps),
    owner: String(r.owner),
    byAccount: r.account !== null,
    courier: (r.courier as string | null) ?? undefined,
  };
}
// Le premier livreur obtient la commande ; un nouvel essai du même reste valide.
export async function takeDelivery(id: string, courier: string) {
  await query(
    "INSERT INTO demo_deliveries(order_id,courier) VALUES($1,$2) ON CONFLICT DO NOTHING",
    [id, courier],
  );
  const rows = await query(
    "SELECT courier FROM demo_deliveries WHERE order_id=$1",
    [id],
  );
  return rows[0]?.courier === courier;
}
// La clé (order_id, step) arbitre deux transitions simultanées : une seule passe.
export async function advance(id: string, step: number, event: OrderEvent) {
  const rows = await query(
    "INSERT INTO demo_events(order_id,step,status,at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING step",
    [id, step, event.status, event.at],
  );
  return rows.length > 0;
}
