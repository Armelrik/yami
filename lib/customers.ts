import { query } from "./db";
import { DAY } from "./reports";
import { backfill } from "./settlements";
import { RETENTION_DAYS } from "./store";
// Un client = un numéro. Les coordonnées ne vivent que RETENTION_DAYS jours :
// la liste s'arrête à la même durée, même si l'effacement n'est pas encore passé.
export type Customer = {
  phone: string;
  name: string;
  area: string;
  delivered: number;
  failed: number;
  spent: number;
  last: number;
  shop: string;
};
export async function customers(now = Date.now()): Promise<Customer[]> {
  await backfill();
  const rows = await query(
    `SELECT o.customer,o.phone,o.address,o.total,o.confirmed,r.name,
     (SELECT max(e.status) FROM order_events e WHERE e.order_id=o.id AND e.status IN ('livree','refusee','annulee')) AS outcome
     FROM orders o JOIN restaurants r ON r.id=o.restaurant
     WHERE o.confirmed IS NOT NULL AND o.phone<>'' AND o.created>=$1 ORDER BY o.confirmed DESC`,
    [now - RETENTION_DAYS * DAY],
  );
  const list = new Map<string, Customer>();
  for (const r of rows) {
    const phone = String(r.phone);
    // La commande la plus récente vient en premier : elle donne nom et quartier.
    if (!list.has(phone))
      list.set(phone, {
        phone,
        name: String(r.customer),
        area: String(r.address).split(" · ")[0],
        delivered: 0,
        failed: 0,
        spent: 0,
        last: Number(r.confirmed),
        shop: String(r.name),
      });
    const c = list.get(phone)!;
    if (r.outcome === "livree") {
      c.delivered++;
      c.spent += Number(r.total);
    } else if (r.outcome) c.failed++;
  }
  return [...list.values()];
}
