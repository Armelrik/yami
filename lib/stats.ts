import type { Order } from "./core";
import { query } from "./db";
import { dishOf } from "./options";
import { DAY } from "./reports";
export type Stats = {
  orders: number;
  lost: number;
  hours: number[];
  dishes: { name: string; restaurant: string; count: number; sum: number }[];
  shops: { name: string; orders: number; minutes: number }[];
};
// Commandes passées entre deux jours inclus. Les refusées et annulées sont
// seulement comptées : elles n'entrent ni dans les plats ni dans les heures.
export async function stats(
  from: number,
  to: number,
  shop = "",
): Promise<Stats> {
  const span = [from, to + DAY, shop];
  const [rows, steps, names] = await Promise.all([
    query(
      `SELECT o.id,o.payload,o.confirmed,o.restaurant,r.name FROM orders o JOIN restaurants r ON r.id=o.restaurant
       WHERE o.confirmed>=$1 AND o.confirmed<$2 AND ($3='' OR o.restaurant=$3)`,
      span,
    ),
    query(
      `SELECT e.order_id,e.status,e.at FROM order_events e JOIN orders o ON o.id=e.order_id
       WHERE o.confirmed>=$1 AND o.confirmed<$2 AND ($3='' OR o.restaurant=$3)`,
      span,
    ),
    query("SELECT id,name FROM dishes"),
  ]);
  const at = new Map(
    steps.map((e) => [e.order_id + " " + e.status, Number(e.at)]),
  );
  const title = new Map(names.map((d) => [String(d.id), String(d.name)]));
  const hours = Array<number>(24).fill(0),
    dishes = new Map<string, Stats["dishes"][number]>(),
    shops = new Map<string, { name: string; times: number[] }>();
  let lost = 0;
  for (const row of rows) {
    const when = (status: string) => at.get(row.id + " " + status);
    if (when("refusee") || when("annulee")) {
      lost++;
      continue;
    }
    const o: Order = JSON.parse(String(row.payload));
    // Ouagadougou est à l'heure UTC. Une commande pour plus tard compte à
    // l'heure de sa livraison, et pas dans le temps de préparation.
    hours[new Date(o.wanted ?? Number(row.confirmed)).getUTCHours()]++;
    // Un plat reste un seul plat, quels que soient sa taille et ses suppléments.
    for (const l of o.lines) {
      const id = dishOf(l.id);
      const dish = dishes.get(id) ?? {
        name: title.get(id) ?? l.name,
        restaurant: String(row.name),
        count: 0,
        sum: 0,
      };
      dish.count += l.count;
      dish.sum += l.count * l.price;
      dishes.set(id, dish);
    }
    const start = when("acceptee"),
      end = when("prete");
    if (start === undefined || end === undefined || o.wanted) continue;
    const id = String(row.restaurant),
      shop = shops.get(id) ?? { name: String(row.name), times: [] };
    shop.times.push(end - start);
    shops.set(id, shop);
  }
  return {
    orders: rows.length - lost,
    lost,
    hours,
    dishes: [...dishes.values()].sort(
      (a, b) => b.count - a.count || b.sum - a.sum,
    ),
    shops: [...shops.values()]
      .map(({ name, times }) => ({
        name,
        orders: times.length,
        minutes: Math.round(
          times.reduce((s, t) => s + t, 0) / times.length / 60000,
        ),
      }))
      .sort((a, b) => b.minutes - a.minutes),
  };
}
