"use client";
import { useState } from "react";
import { promoLabel, type Promo } from "../../lib/core";
import type { Loyalty as Rule } from "../../lib/loyalty";
import type { Send } from "./forms";
export default function Loyalty({
  loyalty,
  run,
}: {
  loyalty: Rule & { used: number };
  run: Send;
}) {
  const active = loyalty.every > 0;
  const [kind, pick] = useState<Promo["kind"]>(loyalty.kind);
  return (
    <>
      <div className="head">
        <h2>Fidélité</h2>
        {active && (
          <button
            className="ghost"
            onClick={() =>
              confirm(
                "Arrêter la fidélité ? Les comptes repartiront de zéro.",
              ) && run({ action: "loyalty", every: 0, kind: "delivery" })
            }
          >
            Arrêter
          </button>
        )}
      </div>
      <p className="notice" role="status">
        {active
          ? `Active : ${promoLabel(loyalty)} après ${loyalty.every} commande${loyalty.every > 1 ? "s" : ""} livrée${loyalty.every > 1 ? "s" : ""}. Déjà offert ${loyalty.used} fois.`
          : "Arrêtée : les clients ne voient rien."}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run({
            action: "loyalty",
            every: Number(f.get("every")),
            kind,
            value: Number(f.get("value")),
          });
        }}
      >
        Nombre de commandes livrées
        <input
          name="every"
          aria-label="Nombre de commandes livrées"
          type="number"
          min={1}
          max={50}
          required
          defaultValue={loyalty.every || 5}
        />
        Avantage sur la commande suivante
        <select
          aria-label="Avantage fidélité"
          value={kind}
          onChange={(e) => pick(e.target.value as Promo["kind"])}
        >
          <option value="delivery">Livraison offerte</option>
          <option value="amount">Montant en F CFA</option>
          <option value="percent">Pourcentage sur les plats</option>
        </select>
        {kind !== "delivery" && (
          <>
            {kind === "percent" ? "Pourcentage" : "Montant (F CFA)"}
            <input
              key={kind}
              name="value"
              aria-label="Valeur fidélité"
              type="number"
              min={1}
              max={kind === "percent" ? 100 : 1000000}
              required
              defaultValue={kind === loyalty.kind ? loyalty.value : ""}
            />
          </>
        )}
        <p>
          L’avantage est à la charge de Yami : le restaurant et le livreur
          touchent la même somme. Il ne s’ajoute pas à un code promo.
        </p>
        <button className="cta">
          {active ? "Enregistrer" : "Activer la fidélité"}
        </button>
      </form>
    </>
  );
}
