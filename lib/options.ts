// Choix proposés avec un plat. « one » : un seul, obligatoire (taille).
// « many » : plusieurs, facultatif (suppléments). Les prix s'ajoutent au plat.
export type Choice = { name: string; price: number };
export type Group = { name: string; kind: "one" | "many"; choices: Choice[] };
export type Picks = Record<string, string[]>;
type Item = { id: string; price: number; options: Group[] };
export const MAX_GROUPS = 5,
  MAX_CHOICES = 12;
// « | » et « = » séparent les choix dans les clés du panier.
const label = (v: unknown) => {
  const s = typeof v === "string" ? v.replace(/[|=]/g, " ").trim() : "";
  return s && s.length <= 40 ? s : null;
};
const unique = (list: { name: string }[]) =>
  new Set(list.map((x) => x.name.toLowerCase())).size === list.length;
// Rend les choix nettoyés, ou null s'ils sont invalides.
export function parseOptions(input: unknown): Group[] | null {
  if (!Array.isArray(input) || input.length > MAX_GROUPS) return null;
  const groups: Group[] = [];
  for (const g of input) {
    const name = label(g?.name),
      list = g?.choices;
    if (!name || (g.kind !== "one" && g.kind !== "many")) return null;
    if (!Array.isArray(list) || !list.length || list.length > MAX_CHOICES)
      return null;
    const choices: Choice[] = [];
    for (const c of list) {
      const title = label(c?.name);
      if (!title || !Number.isInteger(c.price)) return null;
      if (c.price < 0 || c.price > 100000) return null;
      choices.push({ name: title, price: c.price });
    }
    if (!unique(choices)) return null;
    groups.push({ name, kind: g.kind, choices });
  }
  return unique(groups) ? groups : null;
}
// Clé du panier : « 12|Taille=Grande|Suppléments=Fromage », toujours dans
// l'ordre de la carte pour qu'un même plat ne fasse qu'une ligne.
export const cartKey = ({ id, options }: Item, picks: Picks) =>
  [
    id,
    ...options.flatMap((g) =>
      g.choices
        .filter((c) => picks[g.name]?.includes(c.name))
        .map((c) => g.name + "=" + c.name),
    ),
  ].join("|");
export const dishOf = (key: string) => key.split("|")[0];
// Prix et libellés des choix d'une clé ; null si elle ne suit pas la carte.
export function readKey(dish: Item, key: string) {
  const picks: Picks = {};
  for (const part of key.split("|").slice(1)) {
    const [group, choice] = part.split("=");
    if (!Object.hasOwn(picks, group)) picks[group] = [];
    picks[group].push(choice);
  }
  if (cartKey(dish, picks) !== key) return null;
  const chosen = dish.options.map((g) => ({
    kind: g.kind,
    list: g.choices.filter((c) => picks[g.name]?.includes(c.name)),
  }));
  if (chosen.some((g) => g.kind === "one" && g.list.length !== 1)) return null;
  const list = chosen.flatMap((g) => g.list);
  return {
    price: dish.price + list.reduce((s, c) => s + c.price, 0),
    names: list.map((c) => c.name),
  };
}
// Prix affiché sur la carte : le moins cher possible, et s'il peut monter
// à cause d'un choix obligatoire.
export function startPrice({ price, options }: Item) {
  const prices = options
    .filter((g) => g.kind === "one")
    .map((g) => g.choices.map((c) => c.price));
  return {
    price: price + prices.reduce((s, p) => s + Math.min(...p), 0),
    varies: prices.some((p) => new Set(p).size > 1),
  };
}
