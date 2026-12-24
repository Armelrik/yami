import { query } from "./db";
// Montant fixe versé au livreur par course livrée, rangé à part du catalogue
// public (settings, ligne 4 ; la 3 garde les clés de notification).
const ROW = 4,
  DEFAULT = 500;
export async function getPay() {
  const [row] = await query("SELECT payload FROM settings WHERE id=$1", [ROW]);
  return row ? Number(JSON.parse(String(row.payload))) : DEFAULT;
}
export const savePay = (amount: number) =>
  query(
    "INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [ROW, JSON.stringify(amount)],
  );
