"use client";
import { useState } from "react";
import {
  normalize,
  shopStatus,
  type Dish,
  type Restaurant,
} from "../../lib/core";
import { isSample } from "../../lib/launch";
import Hours from "../hours";
import Share from "../share";
import Picture from "../picture";
import type { Data } from "./admin";
import Dishes from "./dishes";
import { RestaurantForm, type Send } from "./forms";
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
              {isSample(r) && " · Exemple"}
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
          <Share
            id={shop.id}
            name={shop.name}
            label="Partager sa page"
            poster
          />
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
