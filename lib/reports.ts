import type { Order } from "./core";
import { query } from "./db";
export const DAY = 86400000;
// Jour « AAAA-MM-JJ » en début de journée ; Ouagadougou est à l'heure UTC.
export function parseDay(input: unknown) {
  if (typeof input !== "string" || !/^\d{4}-\d\d-\d\d$/.test(input))
    return null;
  const at = Date.parse(input + "T00:00:00Z");
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== input
    ? null
    : at;
}
const blank = () => ({
  orders: 0,
  dishes: 0,
  delivery: 0,
  service: 0,
  discount: 0,
  commission: 0,
  pay: 0,
  cash: 0,
});
export type Sums = ReturnType<typeof blank>;
export type Report = {
  total: Sums;
  restaurants: (Sums & { name: string })[];
  couriers: (Sums & { name: string })[];
};
// Commandes livrées entre deux jours inclus, à la date de livraison.
export async function report(from: number, to: number): Promise<Report> {
  const rows = await query(
    `SELECT o.payload,o.commission,o.restaurant,r.name,d.courier,d.pay,coalesce(s.name||' · '||a.phone,a.phone) AS phone FROM order_events e
     JOIN orders o ON o.id=e.order_id JOIN restaurants r ON r.id=o.restaurant
     LEFT JOIN deliveries d ON d.order_id=o.id LEFT JOIN accounts a ON a.id=d.courier
     LEFT JOIN staff_access s ON s.account_id=a.id
     WHERE e.status='livree' AND e.at>=$1 AND e.at<$2`,
    [from, to + DAY],
  );
  const total = blank(),
    restaurants = new Map<string, Sums & { name: string }>(),
    couriers: typeof restaurants = new Map();
  const group = (map: typeof restaurants, key: unknown, name: unknown) => {
    const id = String(key);
    if (!map.has(id)) map.set(id, { name: String(name), ...blank() });
    return map.get(id)!;
  };
  for (const row of rows) {
    const o: Order = JSON.parse(String(row.payload));
    for (const sums of [
      total,
      group(restaurants, row.restaurant, row.name),
      group(couriers, row.courier, row.phone ?? "Livreur inconnu"),
    ]) {
      sums.orders++;
      sums.dishes += o.subtotal;
      sums.delivery += o.delivery;
      sums.service += o.service;
      sums.discount += o.discount;
      sums.commission += Number(row.commission ?? 0);
      sums.pay += Number(row.pay ?? 0);
      sums.cash += o.total;
    }
  }
  const sorted = (map: typeof restaurants) =>
    [...map.values()].sort((a, b) => b.cash - a.cash);
  return {
    total,
    restaurants: sorted(restaurants),
    couriers: sorted(couriers),
  };
}
