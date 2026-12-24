import type { Order } from "./core";
import { query } from "./db";
import { isTrial, samples } from "./launch";
import { backfill } from "./settlements";
type Row = Record<string, unknown>;
const marks = (list: unknown[]) => list.map((_, i) => "$" + (i + 1)).join(",");
// Commandes confirmées chez un restaurant d'exemple. Le nom enregistré avec la
// commande fait foi : un exemple renommé garde ses vraies commandes.
async function list() {
  const shops = Object.keys(samples);
  const rows = await query(
    `SELECT id,payload FROM orders WHERE confirmed IS NOT NULL AND restaurant IN (${marks(shops)})`,
    shops,
  );
  return rows
    .filter((r) => isTrial(JSON.parse(String(r.payload)) as Order))
    .map((r) => String(r.id));
}
export const countTrials = async () => (await list()).length;
// Efface les essais avec leurs étapes, avis et codes promo utilisés. Rend le
// nombre effacé et les soldes devenus négatifs, que l'administrateur vérifie.
export async function eraseTrials() {
  const ids = new Set(await list());
  if (!ids.size) return { erased: 0, check: 0 };
  await backfill();
  const [delivered, settled] = await Promise.all([
    query(
      `SELECT o.id,o.restaurant,o.total,o.dishes,o.commission,d.courier,d.pay FROM order_events e JOIN orders o ON o.id=e.order_id
       LEFT JOIN deliveries d ON d.order_id=o.id WHERE e.status='livree'`,
    ),
    query(
      "SELECT kind,target,sum(amount) AS amount FROM settlements WHERE cancelled=0 GROUP BY kind,target",
    ),
  ]);
  const real = delivered.filter((r) => !ids.has(String(r.id)));
  let check = 0;
  for (const { kind, target, amount } of settled as Row[]) {
    const mine = real.filter(
      (r) => (kind === "courier" ? r.courier : r.restaurant) === target,
    );
    // Sans vraie livraison, ces versements ne concernaient que des essais.
    if (!mine.length)
      await query(
        "UPDATE settlements SET cancelled=1 WHERE kind=$1 AND target=$2",
        [String(kind), String(target)],
      );
    else {
      const due = mine.reduce(
        (s, r) =>
          s +
          (kind === "courier"
            ? Number(r.total) - Number(r.pay ?? 0)
            : Number(r.dishes) - Number(r.commission ?? 0)),
        0,
      );
      if (due < Number(amount)) check++;
    }
  }
  const all = [...ids];
  for (let i = 0; i < all.length; i += 100) {
    const part = all.slice(i, i + 100);
    await query(`DELETE FROM orders WHERE id IN (${marks(part)})`, part);
  }
  return { erased: all.length, check };
}
