import type { Promo } from "./core";
import { query } from "./db";
// Un avantage après un nombre de commandes livrées ; every = 0 : arrêté. Seules
// comptent les commandes passées depuis l'activation. Réglages, ligne 6.
export type Loyalty = Pick<Promo, "kind" | "value"> & {
  every: number;
  since: number;
};
const ROW = 6;
const none: Loyalty = { every: 0, kind: "delivery", value: 0, since: 0 };
export async function getLoyalty(): Promise<Loyalty> {
  const [row] = await query("SELECT payload FROM settings WHERE id=$1", [ROW]);
  return row ? JSON.parse(String(row.payload)) : none;
}
export async function saveLoyalty(
  next: Omit<Loyalty, "since">,
  now = Date.now(),
) {
  const { every, since } = await getLoyalty();
  await query(
    "INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [ROW, JSON.stringify({ ...next, since: every ? since : now })],
  );
}
const has = (status: string) =>
  `EXISTS(SELECT 1 FROM order_events e WHERE e.order_id=o.id AND e.status IN (${status}))`;
// Une commande refusée ou annulée rend son avantage.
const spent = `o.loyalty=1 AND o.confirmed IS NOT NULL AND NOT ${has("'refusee','annulee'")}`;
export type Progress = Loyalty & { done: number; ready: boolean };
// Le compte suit l'appareil ou le compte client, comme « Mes commandes » : un
// numéro saisi à la main ne révèle ni ne prend l'avantage d'une autre personne.
export async function progress(owner: string): Promise<Progress | null> {
  const loyalty = await getLoyalty();
  if (!loyalty.every) return null;
  const [last] = await query(
    `SELECT max(o.confirmed) AS at FROM orders o WHERE o.owner=$1 AND ${spent}`,
    [owner],
  );
  const [row] = await query(
    `SELECT count(*) AS done FROM orders o WHERE o.owner=$1 AND o.confirmed>$2 AND ${has("'livree'")}`,
    [owner, Math.max(loyalty.since, Number(last?.at ?? 0))],
  );
  const done = Math.min(loyalty.every, Number(row.done));
  return { ...loyalty, done, ready: done >= loyalty.every };
}
export async function countRewards() {
  const [row] = await query(
    `SELECT count(*) AS n FROM orders o WHERE ${spent}`,
  );
  return Number(row.n);
}
