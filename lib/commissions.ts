import { query } from "./db";
// Taux en centièmes de pour cent (1250 = 12,5 %), rangés à part du catalogue :
// celui-ci est envoyé aux clients, qui n'ont pas à connaître les commissions.
export type Rates = { base: number; shops: Record<string, number> };
const ROW = 2,
  DEFAULT = 1000;
export async function getRates(): Promise<Rates> {
  const [row] = await query("SELECT payload FROM settings WHERE id=$1", [ROW]);
  return {
    base: DEFAULT,
    shops: {},
    ...(row && JSON.parse(String(row.payload))),
  };
}
export const saveRates = (rates: Rates) =>
  query(
    "INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [ROW, JSON.stringify(rates)],
  );
export const isRate = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10000;
// Commission sur le prix complet des plats, arrondie au franc.
export async function commission(restaurant: string, dishes: number) {
  const { base, shops } = await getRates();
  return Math.round((dishes * (shops[restaurant] ?? base)) / 10000);
}
