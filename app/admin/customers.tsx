"use client";
import { useEffect, useState } from "react";
import { money, normalize } from "../../lib/core";
import type { Customer } from "../../lib/customers";
import { api } from "../client";
import { usePages } from "./pager";
const REGULAR = 3,
  AWAY = 30;
const groups = {
  tous: { name: "Tous", keep: () => true },
  habitues: {
    name: "Habitués",
    keep: (c: Customer) => c.delivered >= REGULAR,
  },
  absents: {
    name: "Absents",
    keep: (c: Customer) => c.last < Date.now() - AWAY * 86400000,
  },
};
type Group = keyof typeof groups;
const hints: Record<Group, string> = {
  tous: "Du plus récent au plus ancien.",
  habitues: `Au moins ${REGULAR} commandes livrées.`,
  absents: `Aucune commande depuis ${AWAY} jours.`,
};
const plural = (n: number, word: string) =>
  `${n} ${word
    .split(" ")
    .map((w) => w + (n > 1 ? "s" : ""))
    .join(" ")}`;
export default function Customers() {
  const [all, list] = useState<Customer[]>(),
    [failed, fail] = useState(false),
    [group, pick] = useState<Group>("tous"),
    [query, search] = useState("");
  useEffect(() => {
    api(undefined, "GET", "/api/report?vue=clients").then(list, () =>
      fail(true),
    );
  }, []);
  // Un numéro se cherche avec ou sans espaces.
  const wanted = normalize(query.trim()),
    digits = wanted.replace(/[\s+]/g, "");
  const found = (all ?? []).filter(
    (c) =>
      groups[group].keep(c) &&
      (normalize([c.name, c.area, c.shop].join(" ")).includes(wanted) ||
        (/^\d+$/.test(digits) && c.phone.includes(digits))),
  );
  const { shown, pager, turn } = usePages(found, "Pages de clients");
  return (
    <>
      <h2>Clients</h2>
      <div className="tabs">
        {(Object.keys(groups) as Group[]).map((g) => (
          <button
            key={g}
            aria-pressed={group === g}
            className={group === g ? "active" : ""}
            onClick={() => {
              pick(g);
              turn(1);
            }}
          >
            {groups[g].name}
            {all && ` (${all.filter(groups[g].keep).length})`}
          </button>
        ))}
      </div>
      <p>{hints[group]}</p>
      <input
        className="find"
        type="search"
        aria-label="Rechercher un client"
        placeholder="Nom, téléphone, quartier ou restaurant"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          turn(1);
        }}
      />
      {failed && <p role="alert">Clients indisponibles. Rechargez la page.</p>}
      {!all && !failed && <p>Chargement…</p>}
      {shown.map((c) => (
        <article key={c.phone}>
          <div className="row">
            <div>
              <strong>{c.name}</strong>
              {c.phone}
            </div>
            <a
              className="ghost"
              href={"tel:" + c.phone}
              aria-label={"Appeler " + c.name}
            >
              Appeler
            </a>
          </div>
          {plural(c.delivered, "commande livrée")} · {money(c.spent)}
          {c.failed > 0 && ` · ${c.failed} sans suite`}
          <br />
          Dernière le {new Date(c.last).toLocaleDateString("fr-FR")} · {c.shop}
          <br />
          Quartier : {c.area}
        </article>
      ))}
      {all && !found.length && (
        <p>{query ? "Aucun résultat." : "Aucun client pour le moment."}</p>
      )}
      {pager}
      <p>
        La liste couvre les 90 derniers jours. Appelez pour le suivi d’une
        commande ou un avis, pas pour de la publicité : c’est l’engagement
        affiché aux clients.
      </p>
    </>
  );
}
