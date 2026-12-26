import type { Order } from "./core";
import { query } from "./db";
// Argent en circulation : un livreur remet ses espèces à Yami, Yami verse leur
// dû aux restaurants. Le solde porte sur toutes les commandes livrées.
export type Kind = "courier" | "restaurant";
export type Balance = {
  kind: Kind;
  id: string;
  name: string;
  // Pour un livreur, due est déjà diminué de ce qu'il a gagné (kept).
  due: number;
  kept: number;
  settled: number;
};
export type Settlement = {
  id: string;
  kind: Kind;
  name: string;
  amount: number;
  note: string;
  at: number;
  cancelled: boolean;
};
// Les commandes antérieures à ces colonnes sont complétées une seule fois.
export async function backfill() {
  const rows = await query("SELECT id,payload FROM orders WHERE total IS NULL");
  for (const row of rows) {
    const o: Order = JSON.parse(String(row.payload));
    await query("UPDATE orders SET total=$1,dishes=$2 WHERE id=$3", [
      o.total,
      o.subtotal,
      String(row.id),
    ]);
  }
}
export async function balances(): Promise<Balance[]> {
  await backfill();
  const delivered = (join: string) =>
    `FROM order_events e JOIN orders o ON o.id=e.order_id ${join} WHERE e.status='livree'`;
  const [couriers, restaurants, settled] = await Promise.all([
    query(
      `SELECT d.courier AS id,coalesce(s.name||' · '||a.phone,a.phone) AS name,sum(o.total-coalesce(d.pay,0)) AS due,sum(coalesce(d.pay,0)) AS kept ${delivered("JOIN deliveries d ON d.order_id=o.id JOIN accounts a ON a.id=d.courier LEFT JOIN staff_access s ON s.account_id=a.id")} GROUP BY d.courier,a.phone,s.name`,
    ),
    query(
      `SELECT o.restaurant AS id,r.name,sum(o.dishes-coalesce(o.commission,0)) AS due ${delivered("JOIN restaurants r ON r.id=o.restaurant")} GROUP BY o.restaurant,r.name`,
    ),
    query(
      "SELECT kind,target,sum(amount) AS amount FROM settlements WHERE cancelled=0 GROUP BY kind,target",
    ),
  ]);
  const build = (kind: Kind, rows: typeof couriers) =>
    rows.map((r) => ({
      kind,
      id: String(r.id),
      name: String(r.name),
      due: Number(r.due),
      kept: Number(r.kept ?? 0),
      settled: Number(
        settled.find((s) => s.kind === kind && s.target === r.id)?.amount ?? 0,
      ),
    }));
  return [
    ...build("courier", couriers),
    ...build("restaurant", restaurants),
  ].sort((a, b) => b.due - b.settled - (a.due - a.settled));
}
export async function listSettlements(): Promise<Settlement[]> {
  const rows = await query(
    `SELECT s.*,coalesce(p.name||' · '||a.phone,a.phone,r.name,'') AS name FROM settlements s
     LEFT JOIN accounts a ON s.kind='courier' AND a.id=s.target
     LEFT JOIN staff_access p ON p.account_id=a.id
     LEFT JOIN restaurants r ON s.kind='restaurant' AND r.id=s.target
     ORDER BY s.created DESC LIMIT 100`,
  );
  return rows.map((r) => ({
    id: String(r.id),
    kind: r.kind as Kind,
    name: String(r.name),
    amount: Number(r.amount),
    note: String(r.note),
    at: Number(r.created),
    cancelled: Number(r.cancelled) === 1,
  }));
}
// L'identifiant vient du navigateur : un double envoi ne compte qu'une fois.
export async function settle(s: {
  id: string;
  kind: Kind;
  target: string;
  amount: number;
  note: string;
  author: string;
}) {
  // Le rang est lu avant le solde et n'est pris qu'une fois : si un autre
  // versement passe entre-temps, l'ajout échoue et le solde est relu.
  for (let tries = 0; tries < 5; tries++) {
    const known = await query("SELECT 1 AS x FROM settlements WHERE id=$1", [
      s.id,
    ]);
    if (known.length) return true;
    const [{ turn }] = await query(
      "SELECT count(*)+1 AS turn FROM settlements WHERE kind=$1 AND target=$2",
      [s.kind, s.target],
    );
    const balance = (await balances()).find(
      (b) => b.kind === s.kind && b.id === s.target,
    );
    if (!balance || s.amount > balance.due - balance.settled) return false;
    const added = await query(
      "INSERT INTO settlements(id,kind,target,amount,note,author,created,turn) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id",
      [
        s.id,
        s.kind,
        s.target,
        s.amount,
        s.note,
        s.author,
        Date.now(),
        Number(turn),
      ],
    );
    if (added.length) return true;
  }
  return false;
}
// Une erreur s'annule sans s'effacer : la ligne reste visible.
export const cancelSettlement = (id: string) =>
  query("UPDATE settlements SET cancelled=1 WHERE id=$1", [id]);
