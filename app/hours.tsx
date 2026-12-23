"use client";
import { useState } from "react";
import { shopStatus, type Restaurant } from "../lib/core";
// Plage quotidienne, commune à l'administration et à la cuisine.
export default function Hours({
  shop,
  save,
}: {
  shop: Restaurant;
  save: (body: object) => Promise<unknown>;
}) {
  const [done, finish] = useState(""),
    [from, to] = shop.hours.split("-");
  const store = async (hours: string, message: string) => {
    finish("");
    if (await save({ action: "hours", id: shop.id, hours })) finish(message);
  };
  return (
    <>
      <form
        className="hours"
        key={shop.hours}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          store(f.get("from") + "-" + f.get("to"), "Horaires enregistrés.");
        }}
      >
        <div>
          Ouvre à
          <input
            type="time"
            name="from"
            aria-label="Ouvre à"
            required
            defaultValue={from}
          />
        </div>
        <div>
          Ferme à
          <input
            type="time"
            name="to"
            aria-label="Ferme à"
            required
            defaultValue={to}
          />
        </div>
        <button className="ghost">Enregistrer les horaires</button>
        {shop.hours && (
          <button
            type="button"
            className="ghost"
            onClick={() => store("", "Horaires supprimés.")}
          >
            Sans horaires
          </button>
        )}
      </form>
      {shop.enabled && !shop.open && (
        <p>{shopStatus(shop)} : aucune commande n’est reçue d’ici là.</p>
      )}
      {done && <p role="status">{done}</p>}
    </>
  );
}
