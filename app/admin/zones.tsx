"use client";
import { useState } from "react";
import { deliveryFee, money, normalize, ownFee } from "../../lib/core";
import type { Data } from "./admin";
import type { Send } from "./forms";
import { usePages } from "./pager";
// Vide : le quartier suit le montant général.
const read = (form: HTMLFormElement) => {
  const f = new FormData(form);
  const amount = (key: string) =>
    f.get(key) === "" ? null : Number(f.get(key));
  return { name: f.get("name"), fee: amount("fee"), pay: amount("pay") };
};
export default function Zones({
  data: { settings: s, pay, pays },
  run,
}: {
  data: Data;
  run: Send;
}) {
  const [query, search] = useState("");
  const found = s.zones.filter((z) =>
    normalize(z).includes(normalize(query.trim())),
  );
  const { shown, pager, turn } = usePages(found, "Pages de quartiers");
  const ownPay = (z: string) => (Object.hasOwn(pays, z) ? pays[z] : undefined);
  const field = (
    name: "fee" | "pay",
    title: string,
    zone: string,
    value?: number,
  ) => (
    <>
      {title} (F CFA)
      <input
        name={name}
        aria-label={title + " · " + zone}
        type="number"
        min={0}
        max={1000000}
        placeholder={"Vide : " + money(name === "fee" ? s.delivery : pay)}
        defaultValue={value ?? ""}
      />
    </>
  );
  return (
    <>
      <h2>Quartiers</h2>
      <p>
        Sans montant propre, un quartier suit les montants généraux :{" "}
        {money(s.delivery)} pour le client, {money(pay)} pour le livreur.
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
          {field("fee", "Prix pour le client", "nouveau")}
          {field("pay", "Paie du livreur", "nouveau")}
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
        const own = ownFee(s, z),
          reward = ownPay(z),
          loss = (reward ?? pay) - deliveryFee(s, z);
        return (
          <article key={z}>
            <div className="row">
              <div>
                <strong>{z}</strong>
                Livreur : {money(reward ?? pay)}
                {loss > 0 && (
                  <>
                    <br />
                    Yami complète {money(loss)} par course.
                  </>
                )}
              </div>
              <strong>{money(deliveryFee(s, z))}</strong>
            </div>
            {/* Se referme après l'enregistrement. */}
            <details key={own + "/" + reward}>
              <summary>Modifier</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run({ action: "zone", ...read(e.currentTarget), name: z });
                }}
              >
                {field("fee", "Prix pour le client", z, own)}
                {field("pay", "Paie du livreur", z, reward)}
                <button className="cta">Enregistrer</button>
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
