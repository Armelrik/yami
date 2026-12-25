import { randomUUID } from "node:crypto";
import {
  defaults,
  withinHours,
  type Catalog,
  type Dish,
  type Restaurant,
  type Settings,
} from "./core";
import { query } from "./db";
import { samples } from "./launch";
export async function getSettings(): Promise<Settings> {
  const [row] = await query("SELECT payload FROM settings WHERE id=1");
  return { ...defaults, ...(row ? JSON.parse(String(row.payload)) : {}) };
}
// Plats à la une : settings, ligne 5 (la 4 garde la paie des livreurs).
const FEATURED = 5;
async function getFeatured(): Promise<string[]> {
  const [row] = await query("SELECT payload FROM settings WHERE id=$1", [
    FEATURED,
  ]);
  return row ? JSON.parse(String(row.payload)) : [];
}
export const saveFeatured = (ids: string[]) =>
  query(
    "INSERT INTO settings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [FEATURED, JSON.stringify(ids)],
  );
export async function getCatalog(): Promise<Catalog> {
  const [restaurants, dishes, settings, ratings, featured] = await Promise.all([
    query(
      "SELECT id,name,image,zone,description,hours,is_open FROM restaurants WHERE archived=0 ORDER BY created,id",
    ),
    query(
      "SELECT d.* FROM dishes d JOIN restaurants r ON r.id=d.restaurant WHERE d.archived=0 AND r.archived=0 ORDER BY d.created,d.id",
    ),
    getSettings(),
    query(
      "SELECT restaurant,avg(rating) AS rating,count(*) AS reviews FROM reviews GROUP BY restaurant",
    ),
    getFeatured(),
  ]);
  const rated = (id: unknown) => ratings.find((x) => x.restaurant === id);
  return {
    restaurants: restaurants.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      image: String(r.image),
      zone: String(r.zone ?? ""),
      description: String(r.description ?? ""),
      hours: String(r.hours ?? ""),
      enabled: Number(r.is_open) === 1,
      open: Number(r.is_open) === 1 && withinHours(String(r.hours ?? "")),
      rating: Number(rated(r.id)?.rating ?? 0),
      reviews: Number(rated(r.id)?.reviews ?? 0),
    })),
    dishes: dishes.map((d) => ({
      id: String(d.id),
      restaurant: String(d.restaurant),
      name: String(d.name),
      price: Number(d.price),
      category: Number(d.category),
      image: String(d.image),
      description: String(d.description ?? ""),
      options: JSON.parse(String(d.options ?? "[]")),
      available: Number(d.available) === 1,
    })),
    settings,
    featured: featured.filter((id) => dishes.some((d) => d.id === id)),
  };
}
export async function saveSettings(value: object) {
  await query(
    "INSERT INTO settings(id,payload) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
    [JSON.stringify(value)],
  );
}
export async function saveRestaurant(
  r: Pick<Restaurant, "name" | "zone" | "description"> & {
    id?: string;
    image?: string;
  },
) {
  if (r.id)
    await query(
      "UPDATE restaurants SET name=$1,zone=$2,description=$3,image=coalesce($4,image) WHERE id=$5",
      [r.name, r.zone, r.description, r.image ?? null, r.id],
    );
  else
    await query(
      "INSERT INTO restaurants(id,name,zone,description,image,created) VALUES($1,$2,$3,$4,$5,$6)",
      [randomUUID(), r.name, r.zone, r.description, r.image ?? "", Date.now()],
    );
}
export async function saveDish(
  d: Omit<Dish, "id" | "image" | "options" | "available"> & {
    id?: string;
    newId?: string;
    image?: string;
    options?: Dish["options"];
  },
) {
  if (d.id)
    await query(
      "UPDATE dishes SET name=$1,price=$2,category=$3,restaurant=$4,description=$5,image=coalesce($6,image),options=coalesce($7,options) WHERE id=$8",
      [
        d.name,
        d.price,
        d.category,
        d.restaurant,
        d.description,
        d.image ?? null,
        d.options ? JSON.stringify(d.options) : null,
        d.id,
      ],
    );
  else
    await query(
      "INSERT INTO dishes(id,name,price,category,restaurant,description,image,created,options) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING",
      [
        d.newId ?? randomUUID(),
        d.name,
        d.price,
        d.category,
        d.restaurant,
        d.description,
        d.image ?? "",
        Date.now(),
        JSON.stringify(d.options ?? []),
      ],
    );
}
export const setOpen = (id: string, value: boolean) =>
  query("UPDATE restaurants SET is_open=$1 WHERE id=$2", [Number(value), id]);
// Ouvre ou ferme ensemble les restaurants d'exemple, sans toucher aux vrais.
export async function setDemo(value: boolean) {
  for (const [id, name] of Object.entries(samples))
    await query(
      "UPDATE restaurants SET is_open=$1 WHERE id=$2 AND name=$3 AND archived=0",
      [Number(value), id, name],
    );
}
export const setHours = (id: string, hours: string) =>
  query("UPDATE restaurants SET hours=$1 WHERE id=$2", [hours, id]);
export const setAvailable = (id: string, value: boolean) =>
  query("UPDATE dishes SET available=$1 WHERE id=$2", [Number(value), id]);
export const archive = (kind: "restaurant" | "dish", id: string) =>
  query(
    kind === "dish"
      ? "UPDATE dishes SET archived=1 WHERE id=$1"
      : "UPDATE restaurants SET archived=1,is_open=0 WHERE id=$1",
    [id],
  );
// Les photos arrivent déjà réduites par le navigateur ; le type est vérifié ici.
const kinds: [string, (b: Buffer) => boolean][] = [
  ["image/webp", (b) => b.toString("latin1", 8, 12) === "WEBP"],
  ["image/jpeg", (b) => b.readUInt16BE(0) === 0xffd8],
  ["image/png", (b) => b.toString("latin1", 1, 4) === "PNG"],
];
export const imageType = (b: Buffer) =>
  b.length > 12 ? kinds.find(([, test]) => test(b))?.[0] : undefined;
export async function saveImage(base64: string) {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > 400000 || !imageType(bytes)) return null;
  const id = randomUUID();
  await query("INSERT INTO images(id,data) VALUES($1,$2)", [
    id,
    bytes.toString("base64"),
  ]);
  return "/api/images/" + id;
}
export async function readImage(id: string) {
  const [row] = await query("SELECT data FROM images WHERE id=$1", [id]);
  return row ? Buffer.from(String(row.data), "base64") : null;
}
