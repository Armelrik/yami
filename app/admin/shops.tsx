"use client";
import { useState } from "react";
import {
  categories,
  money,
  normalize,
  shopStatus,
  type Dish,
  type Restaurant,
} from "../../lib/core";
import Hours from "../hours";
import Picture from "../picture";
import type { Data } from "./admin";
import { DishForm, RestaurantForm, type Send } from "./forms";
import { usePages } from "./pager";
export function ShopList({ data, run }: { data: Data; run: Send }) {
  const [adding, add] = useState(false),
    [query, search] = useState("");
  const matches = data.restaurants.filter((r) =>
    normalize(r.name + " " + r.zone).includes(normalize(query.trim())),
  );
  const { shown, pager, turn } = usePages(matches, "Pages de restaurants");
  return (
    <>
      <div className="head">
        <h2>Restaurants</h2>
        <button
          className="ghost"
          aria-label={adding ? "Fermer" : "Ajouter un restaurant"}
          onClick={() => add(!adding)}
        >
          {adding ? "Fermer" : "Ajouter"}
        </button>
      </div>
      {adding && (
        <div className="card">
          <RestaurantForm
            run={run}
            done={() => {
              // Le nouveau restaurant est le dernier : on affiche sa page.
              add(false);
              search("");
              turn(Infinity);
            }}
          />
        </div>
      )}
      <input
        className="find"
        type="search"
        aria-label="Rechercher un restaurant"
        placeholder="Rechercher un restaurant ou un quartier"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          turn(1);
        }}
      />
      {!matches.length && <p role="status">Aucun restaurant trouvé.</p>}
      {shown.map((r) => {
        const count = data.dishes.filter((d) => d.restaurant === r.id).length;
        return (
          <a
            className="card row"
            key={r.id}
            href={"#restaurants/liste/" + r.id}
          >
            <Picture src={r.image} />
            <div>
              <strong>{r.name}</strong>
              {r.zone && r.zone + " · "}
              {count} plat{count > 1 && "s"}
            </div>
            <span className={r.open ? "state on" : "state"}>
              {shopStatus(r)}
            </span>
          </a>
        );
      })}
      {pager}
    </>
  );
}
const parts = { plats: "Plats", horaires: "Horaires", fiche: "Fiche" };
export function ShopPage({
  shop,
  dishes,
  part,
  run,
}: {
  shop: Restaurant;
  dishes: Dish[];
  part?: string;
  run: Send;
}) {
  const [saved, confirmSave] = useState(false);
  const at = part && Object.hasOwn(parts, part) ? part : "plats";
  return (
    <>
      <a href="#restaurants">← Tous les restaurants</a>
      <div className="head">
        <h2>{shop.name}</h2>
        <button
          role="switch"
          aria-checked={shop.enabled}
          className="ghost switch"
          onClick={() =>
            run({ action: "open", id: shop.id, value: !shop.enabled })
          }
        >
          {shop.enabled ? "Ouvert · Fermer" : "Fermé · Ouvrir aux commandes"}
        </button>
      </div>
      <div className="tabs">
        {Object.entries(parts).map(([key, name]) => (
          <a
            key={key}
            href={`#restaurants/liste/${shop.id}/${key}`}
            className={at === key ? "active" : ""}
            aria-current={at === key ? "page" : undefined}
          >
            {name}
          </a>
        ))}
      </div>
      {at === "plats" && <Dishes shop={shop} dishes={dishes} run={run} />}
      {at === "horaires" && <Hours shop={shop} save={run} />}
      {at === "fiche" && (
        <>
          <RestaurantForm
            value={shop}
            run={run}
            done={() => confirmSave(true)}
          />
          {saved && <p role="status">Fiche enregistrée.</p>}
          <button
            className="ghost"
            onClick={async () => {
              if (
                confirm(`Retirer « ${shop.name} » du site ?`) &&
                (await run({
                  action: "archive",
                  kind: "restaurant",
                  id: shop.id,
                }))
              )
                location.hash = "restaurants";
            }}
          >
            Retirer du site
          </button>
        </>
      )}
    </>
  );
}
function Dishes({
  shop,
  dishes,
  run,
}: {
  shop: Restaurant;
  dishes: Dish[];
  run: Send;
}) {
  const [editing, edit] = useState(""),
    [only, filter] = useState(0);
  const used = categories.flatMap((_, i) =>
    dishes.some((d) => d.category === i) ? [i] : [],
  );
  const sorted = dishes
    .filter((d) => !only || d.category === only)
    .sort((a, b) => a.category - b.category);
  const { shown, pager, turn } = usePages(sorted, "Pages de plats");
  return (
    <>
      <div className="head">
        <select
          aria-label="Filtrer par catégorie"
          value={only}
          onChange={(e) => {
            filter(Number(e.target.value));
            turn(1);
          }}
        >
          <option value={0}>Toutes les catégories ({dishes.length})</option>
          {used.map((i) => (
            <option key={i} value={i}>
              {categories[i]} ({dishes.filter((d) => d.category === i).length})
            </option>
          ))}
        </select>
        <button
          className="ghost"
          onClick={() => edit(editing === "new" ? "" : "new")}
        >
          {editing === "new" ? "Fermer" : "Ajouter un plat"}
        </button>
      </div>
      {editing === "new" && (
        <div className="card">
          <DishForm restaurant={shop.id} run={run} done={() => edit("")} />
        </div>
      )}
      {shown.map((d, i) => (
        <div key={d.id}>
          {d.category !== shown[i - 1]?.category && (
            <h3>{categories[d.category]}</h3>
          )}
          <article>
            <div className="row">
              <Picture src={d.image} category={d.category} />
              <div>
                <strong>{d.name}</strong>
                {money(d.price)}
              </div>
              <button
                role="switch"
                aria-checked={d.available}
                aria-label={"Disponibilité de " + d.name}
                className="ghost switch"
                onClick={() =>
                  run({ action: "available", id: d.id, value: !d.available })
                }
              >
                {d.available ? "Disponible" : "Épuisé"}
              </button>
              <button
                className="ghost"
                aria-label={"Modifier " + d.name}
                onClick={() => edit(editing === d.id ? "" : d.id)}
              >
                {editing === d.id ? "Fermer" : "Modifier"}
              </button>
            </div>
            {editing === d.id && (
              <>
                <DishForm
                  value={d}
                  restaurant={shop.id}
                  run={run}
                  done={() => edit("")}
                />
                <button
                  className="ghost"
                  onClick={() => {
                    if (confirm(`Retirer « ${d.name} » du site ?`))
                      run({ action: "archive", kind: "dish", id: d.id });
                  }}
                >
                  Retirer du site
                </button>
              </>
            )}
          </article>
        </div>
      ))}
      {!dishes.length && <p>Aucun plat pour le moment.</p>}
      {pager}
    </>
  );
}
