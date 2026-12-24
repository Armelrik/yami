"use client";
import { useState } from "react";
import type { Restaurant } from "../../lib/core";
import type { Rates } from "../../lib/commissions";
const percent = (rate: number) => rate / 100;
export default function Commissions({
  rates,
  restaurants,
  run,
}: {
  rates: Rates;
  restaurants: Restaurant[];
  run: (body: object) => Promise<any>;
}) {
  const [done, finish] = useState(false),
    [base, setBase] = useState(String(percent(rates.base)));
  const field = { type: "number", min: 0, max: 100, step: 0.01 } as const;
  return (
    <>
      <h2>Commissions</h2>
      <form
        onChange={() => finish(false)}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const read = (name: string) => Math.round(Number(f.get(name)) * 100);
          const shops = restaurants
            .filter((r) => f.get(r.id) !== "")
            .map((r) => [r.id, read(r.id)]);
          finish(
            !!(await run({
              action: "commissions",
              base: read("base"),
              shops: Object.fromEntries(shops),
            })),
          );
        }}
      >
        Taux général (%)
        <input
          {...field}
          name="base"
          aria-label="Taux général"
          required
          value={base}
          onChange={(e) => setBase(e.target.value)}
        />
        <p>
          Il s’applique à tous les restaurants, y compris les nouveaux, sauf
          ceux qui ont un taux propre ci-dessous.
        </p>
        <h3>Taux propre à un restaurant (%)</h3>
        <p>Laissez vide pour suivre le taux général. 0 = aucune commission.</p>
        {restaurants.map((r) => (
          <div key={r.id}>
            {r.name}
            <input
              {...field}
              name={r.id}
              aria-label={"Taux de " + r.name}
              placeholder={`Taux général : ${base.replace(".", ",") || 0} %`}
              defaultValue={
                rates.shops[r.id] === undefined
                  ? ""
                  : percent(rates.shops[r.id])
              }
            />
          </div>
        ))}
        <button className="cta">Enregistrer les taux</button>
        {done && <p role="status">Taux enregistrés.</p>}
      </form>
      <p>
        La commission porte sur le prix des plats, avant réduction, hors
        livraison et service. Un nouveau taux vaut pour les prochaines commandes
        seulement.
      </p>
    </>
  );
}
