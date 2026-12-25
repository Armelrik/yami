import type { Catalog, Dish } from "./core";
import { bookable } from "./later";
export const MAX_FEATURED = 6;
// Choix reçu de l'administration : des plats de la carte, sans doublon.
export function parseFeatured(value: unknown, dishes: Pick<Dish, "id">[]) {
  if (!Array.isArray(value) || value.length > MAX_FEATURED) return null;
  if (new Set(value).size !== value.length) return null;
  return value.every((id) => dishes.some((d) => d.id === id))
    ? (value as string[])
    : null;
}
// Plats mis en avant, dans l'ordre choisi. Un plat épuisé ou d'un restaurant
// fermé laisse sa place, sauf si plus rien ne peut être commandé.
export function featuredDishes({
  featured = [],
  dishes,
  restaurants,
}: Pick<Catalog, "featured" | "dishes" | "restaurants">) {
  const chosen = featured.flatMap(
    (id) => dishes.find((d) => d.id === id) ?? [],
  );
  const ready = (d: Dish) =>
    d.available &&
    restaurants.some((r) => r.id === d.restaurant && (r.open || bookable(r)));
  return dishes.some(ready) ? chosen.filter(ready) : chosen;
}
