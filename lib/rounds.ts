import type { Order } from "./core";
import { query } from "./db";
import { DAY } from "./reports";
import { backfill } from "./settlements";
export type Rounds = {
  // Depuis le début : espèces encaissées, gains gardés, remises à Yami. due est
  // ce qui revient à Yami, gains déjà déduits.
  cash: number;
  kept: number;
  due: number;
  paid: number;
  payments: { amount: number; at: number }[];
  // Courses livrées dans la période, la plus récente en premier.
  runs: {
    id: string;
    restaurant: string;
    total: number;
    pay: number;
    at: number;
  }[];
};
// Chiffres d'un seul livreur. Le nom, le numéro et l'adresse des clients n'y
// figurent plus une fois la commande livrée.
export async function rounds(
  courier: string,
  from: number,
  to: number,
): Promise<Rounds> {
  await backfill();
  const mine = `FROM order_events e JOIN orders o ON o.id=e.order_id JOIN deliveries d ON d.order_id=o.id
     WHERE e.status='livree' AND d.courier=$1`;
  const [[all], runs, payments] = await Promise.all([
    query(
      `SELECT coalesce(sum(o.total),0) AS cash,coalesce(sum(d.pay),0) AS kept ${mine}`,
      [courier],
    ),
    query(
      `SELECT o.id,o.total,d.pay,o.payload,e.at ${mine} AND e.at>=$2 AND e.at<$3 ORDER BY e.at DESC`,
      [courier, from, to + DAY],
    ),
    query(
      "SELECT amount,created FROM settlements WHERE kind='courier' AND target=$1 AND cancelled=0 ORDER BY created DESC",
      [courier],
    ),
  ]);
  const paid = payments.map((p) => ({
    amount: Number(p.amount),
    at: Number(p.created),
  }));
  return {
    cash: Number(all.cash),
    kept: Number(all.kept),
    due: Number(all.cash) - Number(all.kept),
    paid: paid.reduce((s, p) => s + p.amount, 0),
    payments: paid.slice(0, 100),
    runs: runs.map((r) => ({
      id: String(r.id).slice(0, 6),
      restaurant: (JSON.parse(String(r.payload)) as Order).restaurantName,
      total: Number(r.total),
      pay: Number(r.pay ?? 0),
      at: Number(r.at),
    })),
  };
}
