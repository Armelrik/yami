"use client";
import { ArrowUp } from "lucide-react";
import { useState } from "react";
import { normalize, type Dish } from "../../lib/core";
import { MAX_FEATURED } from "../../lib/featured";
import Picture from "../picture";
import type { Data } from "./admin";
import type { Send } from "./forms";
import { usePages } from "./pager";
export default function Featured({ data, run }: { data: Data; run: Send }) {
  const [query, search] = useState("");
  const chosen = data.featured ?? [],
    full = chosen.length >= MAX_FEATURED;
  const shopOf = (d: Dish) =>
    data.restaurants.find((r) => r.id === d.restaurant);
  const { shown, pager, turn } = usePages(
    data.dishes.filter(
      (d) =>
        !chosen.includes(d.id) &&
        normalize(d.name + " " + shopOf(d)?.name).includes(
          normalize(query.trim()),
        ),
    ),
    "Pages de plats",
  );
  const save = (ids: string[]) => run({ action: "featured", ids });
  const about = (d: Dish) => (
    <>
      <Picture src={d.image} category={d.category} />
      <div>
        <strong>{d.name}</strong>
        {shopOf(d)?.name}
        {!shopOf(d)?.open ? " · Fermé" : !d.available && " · Épuisé"}
      </div>
    </>
  );
  return (
    <>
      <h2>À la une</h2>
      <p>
        Ces plats ouvrent l’accueil, dans cet ordre. Un plat épuisé ou d’un
        restaurant fermé est masqué en attendant.
      </p>
      {!chosen.length && (
        <p role="status">
          Aucun plat choisi : l’accueil commence par les catégories.
        </p>
      )}
      {chosen.map((id, i) => {
        const d = data.dishes.find((x) => x.id === id);
        return (
          d && (
            <div className="card row chosen" key={id}>
              {about(d)}
              {i > 0 && (
                <button
                  className="ghost"
                  aria-label={"Monter " + d.name}
                  onClick={() => {
                    const next = [...chosen];
                    next.splice(i - 1, 2, id, chosen[i - 1]);
                    save(next);
                  }}
                >
                  <ArrowUp />
                </button>
              )}
              <button
                className="ghost"
                aria-label={"Retirer " + d.name}
                onClick={() => save(chosen.filter((x) => x !== id))}
              >
                Retirer
              </button>
            </div>
          )
        );
      })}
      <h2 style={{ marginTop: "2rem" }}>Ajouter un plat</h2>
      {full ? (
        <p role="status">
          {MAX_FEATURED} plats au maximum. Retirez-en un pour en ajouter un
          autre.
        </p>
      ) : (
        <>
          <input
            className="find"
            type="search"
            aria-label="Rechercher un plat"
            placeholder="Rechercher un plat ou un restaurant"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              turn(1);
            }}
          />
          {!shown.length && <p role="status">Aucun plat trouvé.</p>}
          {shown.map((d) => (
            <div className="card row" key={d.id}>
              {about(d)}
              <button
                className="ghost"
                aria-label={"Mettre à la une " + d.name}
                onClick={() => save([...chosen, d.id])}
              >
                Ajouter
              </button>
            </div>
          ))}
          {pager}
        </>
      )}
    </>
  );
}
