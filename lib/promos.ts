import { benefit, money, type Benefit, type Promo } from "./core";
import { query } from "./db";
type Row = Record<string, unknown>;
const toPromo = (r: Row): Promo => ({
  code: String(r.code),
  kind: r.kind as Promo["kind"],
  value: Number(r.value),
  minimum: Number(r.minimum),
  limit: r.max_uses === null ? null : Number(r.max_uses),
  expires: r.expires === null ? null : Number(r.expires),
  active: Number(r.active) === 1,
  used: Number(r.used),
});
const columns =
  "p.*,(SELECT count(*) FROM promo_uses u WHERE u.code=p.code) AS used";
export const listPromos = async () =>
  (await query(`SELECT ${columns} FROM promos p ORDER BY p.created DESC`)).map(
    toPromo,
  );
export async function createPromo(p: Omit<Promo, "active" | "used">) {
  const rows = await query(
    "INSERT INTO promos(code,kind,value,minimum,max_uses,expires,created) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING code",
    [p.code, p.kind, p.value, p.minimum, p.limit, p.expires, Date.now()],
  );
  return rows.length > 0;
}
export const setPromo = (code: string, active: boolean) =>
  query("UPDATE promos SET active=$1 WHERE code=$2", [Number(active), code]);
// Vérifie un code avant le devis : renvoie l'avantage, ou la raison du refus.
export async function checkPromo(
  code: string,
  phone: string,
  subtotal: number,
): Promise<Benefit | string> {
  const [row] = await query(`SELECT ${columns} FROM promos p WHERE p.code=$1`, [
    code,
  ]);
  const promo = row && toPromo(row);
  if (!promo?.active) return "Ce code promo n’est pas valable.";
  if (promo.expires !== null && promo.expires < Date.now())
    return "Ce code promo a expiré.";
  if (subtotal < promo.minimum)
    return `Ce code demande ${money(promo.minimum)} de plats au minimum.`;
  if (promo.limit !== null && promo.used >= promo.limit)
    return "Ce code promo est épuisé.";
  const mine = await query(
    "SELECT 1 AS x FROM promo_uses WHERE code=$1 AND phone=$2",
    [code, phone],
  );
  if (mine.length) return "Ce code a déjà été utilisé avec ce numéro.";
  return benefit(promo);
}
// Réserve le code pour une commande. La clé (code, phone) empêche un double
// usage ; on compte après l'ajout pour ne jamais dépasser la limite.
export async function claimPromo(code: string, phone: string, order: string) {
  await query(
    "INSERT INTO promo_uses(code,phone,order_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
    [code, phone, order],
  );
  const [mine] = await query(
    "SELECT u.order_id,p.max_uses,(SELECT count(*) FROM promo_uses x WHERE x.code=u.code) AS used FROM promo_uses u JOIN promos p ON p.code=u.code WHERE u.code=$1 AND u.phone=$2",
    [code, phone],
  );
  if (mine?.order_id !== order) return false;
  if (mine.max_uses === null || Number(mine.used) <= Number(mine.max_uses))
    return true;
  await releasePromo(order);
  return false;
}
export const releasePromo = (order: string) =>
  query("DELETE FROM promo_uses WHERE order_id=$1", [order]);
