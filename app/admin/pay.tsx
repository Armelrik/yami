"use client";
import { useState } from "react";
import { money } from "../../lib/core";
import type { Send } from "./forms";
export default function Pay({ pay, run }: { pay: number; run: Send }) {
  const [done, finish] = useState("");
  return (
    <>
      <h2 style={{ marginTop: "2rem" }}>Rémunération des livreurs</h2>
      <form
        key={pay}
        onSubmit={async (e) => {
          e.preventDefault();
          finish("");
          const value = Number(new FormData(e.currentTarget).get("pay"));
          if (await run({ action: "pay", value })) finish(money(value));
        }}
      >
        Montant par course livrée (F CFA)
        <input
          name="pay"
          aria-label="Montant par course"
          type="number"
          min={0}
          max={1000000}
          step={1}
          required
          defaultValue={pay}
        />
        <p>
          Il vaut partout, sauf exception :{" "}
          <a href="#reglages/quartiers">prix par quartier</a>. Le livreur garde
          ce montant sur les espèces encaissées et remet le reste. Un nouveau
          montant vaut pour les prochaines courses seulement.
        </p>
        <button className="cta">Enregistrer le montant</button>
      </form>
      {done && (
        <p className="notice" role="status">
          Enregistré. {done} par course.
        </p>
      )}
    </>
  );
}
