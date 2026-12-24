"use client";
import { useState } from "react";
import { normalize, type Restaurant } from "../../lib/core";
import type { Rates } from "../../lib/commissions";
const show = (rate: number) => (rate / 100).toLocaleString("fr-FR") + " %";
const read = (form: HTMLFormElement) =>
  String(new FormData(form).get("rate") ?? "");
const field = {
  name: "rate",
  type: "number",
  min: 0,
  max: 100,
  step: 0.01,
} as const;
export default function Commissions({
  rates,
  restaurants,
  run,
}: {
  rates: Rates;
  restaurants: Restaurant[];
  run: (body: object) => Promise<any>;
}) {
  const [done, finish] = useState(""),
    [query, search] = useState(""),
    [chosen, choose] = useState("");
  const matches = restaurants.filter((r) =>
    normalize(r.name + " " + r.zone).includes(normalize(query.trim())),
  );
  // La recherche sélectionne le premier résultat si le choix n'en fait plus partie.
  const shop = matches.find((r) => r.id === chosen) ?? matches[0];
  const own = shop && rates.shops[shop.id];
  async function save(
    base: number,
    shops: Record<string, number>,
    message: string,
  ) {
    finish("");
    const listed = Object.entries(shops).filter(([id]) =>
      restaurants.some((r) => r.id === id),
    );
    if (
      await run({
        action: "commissions",
        base,
        shops: Object.fromEntries(listed),
      })
    )
      finish(message);
  }
  return (
    <>
      <h2>Commissions</h2>
      <form
        key={"base" + rates.base}
        onSubmit={(e) => {
          e.preventDefault();
          const base = Math.round(Number(read(e.currentTarget)) * 100);
          save(base, rates.shops, `Taux général : ${show(base)}.`);
        }}
      >
        Taux général (%)
        <input
          {...field}
          aria-label="Taux général"
          required
          defaultValue={rates.base / 100}
        />
        <p>
          Il s’applique à tous les restaurants, y compris les nouveaux, sauf
          ceux qui ont un taux propre.
        </p>
        <button className="cta">Enregistrer le taux général</button>
      </form>
      <h3 style={{ marginTop: "1.5rem" }}>Taux propre à un restaurant</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!shop) return;
          const value = read(e.currentTarget),
            { [shop.id]: _, ...shops } = rates.shops;
          if (value !== "") shops[shop.id] = Math.round(Number(value) * 100);
          save(
            rates.base,
            shops,
            shop.name +
              " : " +
              (value === "" ? "taux général" : show(shops[shop.id])) +
              ".",
          );
        }}
      >
        Rechercher
        <input
          type="search"
          aria-label="Rechercher un restaurant"
          placeholder="Nom ou quartier"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
        {shop ? (
          <>
            Restaurant
            <select
              aria-label="Restaurant"
              value={shop.id}
              onChange={(e) => choose(e.target.value)}
            >
              {matches.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ·{" "}
                  {rates.shops[r.id] === undefined
                    ? "taux général"
                    : show(rates.shops[r.id])}
                </option>
              ))}
            </select>
            Taux de {shop.name} (%)
            <input
              {...field}
              key={shop.id + own}
              aria-label="Taux du restaurant"
              placeholder={"Taux général : " + show(rates.base)}
              defaultValue={own === undefined ? "" : own / 100}
            />
            <p>
              Laissez vide pour suivre le taux général. 0 = aucune commission.
            </p>
            <button className="cta">Enregistrer ce taux</button>
          </>
        ) : (
          <p role="status">Aucun restaurant trouvé.</p>
        )}
      </form>
      {done && (
        <p className="notice" role="status">
          Enregistré. {done}
        </p>
      )}
      <p>
        La commission porte sur le prix des plats, avant réduction, hors
        livraison et service. Un nouveau taux vaut pour les prochaines commandes
        seulement.
      </p>
    </>
  );
}
