"use client";
import { useState } from "react";
import {
  deliveryFee,
  money,
  normalize,
  ownFee,
  type Settings,
} from "../../lib/core";
import type { Send } from "./forms";
import { usePages } from "./pager";
// Vide : le quartier suit les frais généraux.
const read = (form: HTMLFormElement) => {
  const f = new FormData(form),
    fee = f.get("fee");
  return { name: f.get("name"), fee: fee === "" ? null : Number(fee) };
};
export default function Zones({
  settings: s,
  run,
}: {
  settings: Settings;
  run: Send;
}) {
  const [query, search] = useState("");
  const found = s.zones.filter((z) =>
    normalize(z).includes(normalize(query.trim())),
  );
  const { shown, pager, turn } = usePages(found, "Pages de quartiers");
  const fee = (label: string, value?: number) => (
    <>
      Frais de livraison (F CFA)
      <input
        name="fee"
        aria-label={label}
        type="number"
        min={0}
        max={1000000}
        placeholder={"Vide : " + money(s.delivery)}
        defaultValue={value ?? ""}
      />
    </>
  );
  return (
    <>
      <h2>Quartiers</h2>
      <p>
        Sans prix propre, un quartier suit les frais généraux :{" "}
        {money(s.delivery)}. La paie du livreur ne change pas.
      </p>
      <details style={{ marginBottom: "1rem" }}>
        <summary>Ajouter un quartier</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (await run({ action: "zone", add: true, ...read(form) }))
              form.reset();
          }}
        >
          Nom du quartier
          <input
            name="name"
            aria-label="Nom du quartier"
            required
            maxLength={60}
          />
          {fee("Frais du nouveau quartier")}
          <button className="cta">Ajouter le quartier</button>
        </form>
      </details>
      <input
        className="find"
        type="search"
        aria-label="Rechercher un quartier"
        placeholder="Rechercher un quartier"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          turn(1);
        }}
      />
      {shown.map((z) => {
        const own = ownFee(s, z);
        return (
          <article key={z}>
            <div className="row">
              <div>
                <strong>{z}</strong>
                {own === undefined ? "Frais généraux" : "Prix propre"}
              </div>
              <strong>{money(deliveryFee(s, z))}</strong>
            </div>
            {/* Se referme après l'enregistrement. */}
            <details key={own ?? "general"}>
              <summary>Modifier</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run({ action: "zone", ...read(e.currentTarget), name: z });
                }}
              >
                {fee("Frais pour " + z, own)}
                <button className="cta">Enregistrer le prix</button>
                {s.zones.length > 1 && (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() =>
                      confirm(`Ne plus livrer ${z} ?`) &&
                      run({ action: "zone-remove", name: z })
                    }
                  >
                    Retirer ce quartier
                  </button>
                )}
              </form>
            </details>
          </article>
        );
      })}
      {!found.length && <p>Aucun résultat.</p>}
      {pager}
    </>
  );
}
