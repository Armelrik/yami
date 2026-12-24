import type { Catalog, Order, Restaurant } from "./core";
// Restaurants d'exemple posés par schema.sql ; renommés, ils comptent comme vrais.
export const samples: Record<string, string> = {
  0: "Chez Awa",
  1: "Le Maquis",
  2: "Chez Fati",
  3: "Chez Mariam",
  4: "Le Coin Braisé",
  5: "Burger du Faso",
  6: "La Pause Fraîche",
  7: "Pizza Karité",
};
export const isSample = ({ id, name }: Pick<Restaurant, "id" | "name">) =>
  samples[id] === name;
// Commande passée chez un restaurant d'exemple : un essai, sans livraison.
export const isTrial = (o: Pick<Order, "lines" | "restaurantName">) =>
  isSample({ id: o.lines[0]?.restaurant, name: o.restaurantName });
type Access = { role: string; restaurant: string | null };
export type Step = { name: string; detail: string; to: string; done: boolean };
// Ce qu'il reste à régler avant d'accepter de vraies commandes.
export function launchSteps({
  restaurants,
  dishes,
  settings: s,
  staff,
}: Catalog & { staff: Access[] }): Step[] {
  const fakes = restaurants.filter(isSample).length,
    real = restaurants.filter((r) => !isSample(r)),
    served = real.filter((r) =>
      dishes.some((d) => d.restaurant === r.id && d.available),
    ),
    alone = real.filter(
      (r) => !staff.some((a) => a.role === "kitchen" && a.restaurant === r.id),
    );
  return [
    {
      name: "Indiquer un contact",
      detail: "Éditeur, téléphone et e-mail, affichés sur le site.",
      to: "reglages/contact",
      done: !!(s.editor && s.phone && s.email),
    },
    {
      name: "Ajouter un vrai restaurant et ses plats",
      detail: real.length
        ? "Il manque des plats disponibles."
        : "Aucun pour le moment.",
      to: "restaurants/liste",
      done: served.length > 0,
    },
    {
      name: "Retirer les restaurants d’exemple",
      detail:
        fakes > 1 ? `Il en reste ${fakes} sur le site.` : "Il en reste un.",
      to: "restaurants/liste",
      done: !fakes,
    },
    {
      name: "Donner un accès à chaque restaurant",
      detail: alone.length
        ? "Sans accès : " + alone.map((r) => r.name).join(", ") + "."
        : "Pour recevoir les commandes sur /pro.",
      to: "reglages/equipe",
      done: real.length > 0 && !alone.length,
    },
    {
      name: "Donner un accès à un livreur",
      detail: "Pour prendre les livraisons sur /pro.",
      to: "reglages/equipe",
      done: staff.some((a) => a.role === "courier"),
    },
    {
      name: "Ouvrir un restaurant aux commandes",
      detail: "À faire en dernier, sur la page du restaurant.",
      to: "restaurants/liste",
      done: served.some((r) => r.enabled),
    },
  ];
}
