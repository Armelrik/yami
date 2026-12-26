import { zoneOf } from "./core";
import { query } from "./db";
// Montant versé au livreur par course livrée, rangé à part du catalogue public :
// settings, ligne 4 pour le montant général, ligne 7 pour les quartiers qui ont
// le leur. Le montant est figé quand le livreur prend la course.
const ROW = 4,
  ZONES = 7,
  DEFAULT = 500;
async function read(id: number) {
  const [row] = await query("SELECT payload FROM settings WHERE id=$1", [id]);
  return row ? JSON.parse(String(row.payload)) : undefined;
}
const save = (id: number, value: unknown) =>
  query(
    "INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [id, JSON.stringify(value)],
  );
export const getPay = async () => Number((await read(ROW)) ?? DEFAULT);
export const savePay = (amount: number) => save(ROW, amount);
export const getZonePays = async (): Promise<Record<string, number>> =>
  (await read(ZONES)) ?? {};
// Sans montant, le quartier revient au montant général.
export async function saveZonePay(zone: string, amount?: number) {
  const { [zone]: _, ...others } = await getZonePays();
  await save(
    ZONES,
    amount === undefined ? others : { ...others, [zone]: amount },
  );
}
// Rend le calcul du montant d'une course d'après son adresse.
export async function payTable() {
  const [base, zones] = await Promise.all([getPay(), getZonePays()]);
  return (address: string) => {
    const zone = zoneOf(address);
    return Object.hasOwn(zones, zone) ? zones[zone] : base;
  };
}
