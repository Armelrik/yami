import { randomUUID } from "node:crypto";
import { saveDish } from "./catalog";
import type { Dish } from "./core";
import { query } from "./db";
// Plats proposés par un restaurant : rien n'apparaît sur le site avant la
// validation. dish vaut "" pour un nouveau plat, image "" pour une photo inchangée.
export type DishRequest = Pick<
  Dish,
  | "id"
  | "restaurant"
  | "name"
  | "price"
  | "category"
  | "image"
  | "description"
  | "options"
> & { dish: string; refused: boolean; note: string };
type Row = Record<string, unknown>;
const toRequest = (r: Row): DishRequest => ({
  id: String(r.id),
  restaurant: String(r.restaurant),
  dish: String(r.dish),
  name: String(r.name),
  price: Number(r.price),
  category: Number(r.category),
  image: String(r.image),
  description: String(r.description),
  options: JSON.parse(String(r.options ?? "[]")),
  refused: Number(r.refused) === 1,
  note: String(r.note),
});
const MAX = 100;
export async function listRequests(restaurant?: string) {
  const rows = await query(
    `SELECT q.* FROM dish_requests q JOIN restaurants r ON r.id=q.restaurant AND r.archived=0
     LEFT JOIN dishes d ON d.id=q.dish
     WHERE (q.dish='' OR d.archived=0) AND (q.restaurant=$1 OR ($1='' AND q.refused=0)) ORDER BY q.created,q.id`,
    [restaurant ?? ""],
  );
  return rows.map(toRequest);
}
const dropImage = (url: string) =>
  query("DELETE FROM images WHERE id=$1", [url.split("/").at(-1)!]);
// Chaque envoi reçoit un nouvel identifiant : l'administrateur valide toujours
// exactement la version qu'il a sous les yeux.
export async function propose(
  r: Omit<DishRequest, "id" | "refused" | "note" | "image" | "options"> & {
    options?: DishRequest["options"];
    image?: string;
    replaces?: string;
  },
) {
  const mine = await listRequests(r.restaurant);
  const old = mine.filter(
    (q) => q.id === r.replaces || (r.dish && q.dish === r.dish),
  );
  if (mine.length - old.length >= MAX) return false;
  const kept = r.image ?? old.find((q) => q.image)?.image ?? "";
  await query(
    "INSERT INTO dish_requests(id,restaurant,dish,name,price,category,image,description,created,options) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [
      randomUUID(),
      r.restaurant,
      r.dish,
      r.name,
      r.price,
      r.category,
      kept,
      r.description,
      Date.now(),
      JSON.stringify(r.options ?? []),
    ],
  );
  for (const q of old) {
    await query("DELETE FROM dish_requests WHERE id=$1", [q.id]);
    if (q.image && q.image !== kept) await dropImage(q.image);
  }
  return true;
}
export async function withdraw(id: string, restaurant: string) {
  const [row] = await query(
    "DELETE FROM dish_requests WHERE id=$1 AND restaurant=$2 RETURNING image",
    [id, restaurant],
  );
  if (row?.image) await dropImage(String(row.image));
}
// Rend le restaurant concerné, ou null si la demande a changé entre-temps.
export async function decide(id: string, approve: boolean, note = "") {
  const found = (await listRequests()).find((q) => q.id === id);
  if (!found) return null;
  if (approve) {
    await saveDish({
      id: found.dish || undefined,
      // Un double appui sur « Valider » ne crée pas deux plats.
      newId: found.id,
      name: found.name,
      price: found.price,
      category: found.category,
      restaurant: found.restaurant,
      description: found.description,
      options: found.options,
      image: found.image || undefined,
    });
    await query("DELETE FROM dish_requests WHERE id=$1", [id]);
  } else
    await query("UPDATE dish_requests SET refused=1,note=$1 WHERE id=$2", [
      note,
      id,
    ]);
  return found.restaurant;
}
