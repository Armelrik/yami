"use client";
import { useRef } from "react";
import { money } from "../../lib/core";
import type { Rounds } from "../../lib/rounds";
import { usePages } from "../admin/pager";
import { usePeriod } from "../admin/period";
import Payments from "./payments";
// Espèces à remettre et courses du livreur connecté.
export default function MyRounds() {
  const { data, period } = usePeriod<Rounds>("Aujourd’hui", "livreur"),
    // Le solde ne dépend pas de la période : il reste affiché.
    last = useRef(data);
  if (data) last.current = data;
  return (
    <>
      {last.current && (
        <Payments
          title="Espèces à remettre"
          due="Encaissé depuis le début"
          kept="Gagné, à garder"
          paid="Déjà remis"
          left="À remettre"
          data={last.current}
        />
      )}
      <h3>Mes courses</h3>
      {period}
      {data && <Runs runs={data.runs} />}
    </>
  );
}
function Runs({ runs }: { runs: Rounds["runs"] }) {
  const { shown, pager } = usePages(runs, "Pages de courses");
  if (!runs.length) return <p>Aucune course livrée sur cette période.</p>;
  return (
    <>
      <div className="totals">
        <div>
          Courses livrées
          <span>{runs.length}</span>
        </div>
        <div>
          Encaissé
          <span>{money(runs.reduce((s, r) => s + r.total, 0))}</span>
        </div>
        <div>
          Gagné
          <span>{money(runs.reduce((s, r) => s + r.pay, 0))}</span>
        </div>
      </div>
      {shown.map((r) => (
        <article key={r.id + r.at}>
          <div className="row">
            <div>
              <strong>{r.restaurant}</strong>
              {new Date(r.at).toLocaleString("fr-FR")} · #{r.id}
            </div>
            <strong>{money(r.total)}</strong>
          </div>
        </article>
      ))}
      {pager}
    </>
  );
}
