import { getRates } from "./commissions";
import { query } from "./db";
import { DAY } from "./reports";
import { backfill } from "./settlements";
import { stats, type Stats } from "./stats";
export type Earnings = {
  // Depuis le début : ce que Yami doit au restaurant et lui a déjà versé.
  due: number;
  paid: number;
  payments: { amount: number; at: number }[];
  // Livraisons de la période ; rate est le taux actuel, en centièmes de %.
  orders: number;
  dishes: number;
  commission: number;
  rate: number;
  stats: Stats;
};
// Chiffres d'un seul restaurant, pour son propre espace. Ni les livreurs, ni
// les clients, ni les notes de versement de l'administrateur n'y figurent.
export async function earnings(
  shop: string,
  from: number,
  to: number,
): Promise<Earnings> {
  await backfill();
  const sums = `SELECT count(*) AS orders,coalesce(sum(o.dishes),0) AS dishes,coalesce(sum(o.commission),0) AS commission
     FROM order_events e JOIN orders o ON o.id=e.order_id WHERE e.status='livree' AND o.restaurant=$1`;
  const [[all], [some], payments, rates, activity] = await Promise.all([
    query(sums, [shop]),
    query(sums + " AND e.at>=$2 AND e.at<$3", [shop, from, to + DAY]),
    query(
      "SELECT amount,created FROM settlements WHERE kind='restaurant' AND target=$1 AND cancelled=0 ORDER BY created DESC",
      [shop],
    ),
    getRates(),
    stats(from, to, shop),
  ]);
  const paid = payments.map((p) => ({
    amount: Number(p.amount),
    at: Number(p.created),
  }));
  return {
    due: Number(all.dishes) - Number(all.commission),
    paid: paid.reduce((s, p) => s + p.amount, 0),
    payments: paid.slice(0, 100),
    orders: Number(some.orders),
    dishes: Number(some.dishes),
    commission: Number(some.commission),
    rate: rates.shops[shop] ?? rates.base,
    stats: activity,
  };
}
