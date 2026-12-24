"use client";
import { money } from "../../lib/core";
import { usePages } from "../admin/pager";
// Solde depuis le début et mouvements enregistrés par l'administrateur.
export default function Payments({
  title,
  due,
  kept,
  paid,
  left,
  data,
}: {
  title: string;
  due: string;
  kept?: string;
  paid: string;
  left: string;
  data: {
    due: number;
    kept?: number;
    paid: number;
    payments: { amount: number; at: number }[];
  };
}) {
  const { shown, pager } = usePages(data.payments, "Pages de " + title);
  return (
    <>
      <h3>{title}</h3>
      <div className="totals">
        <div>
          {due}
          <span>{money(data.due + (data.kept ?? 0))}</span>
        </div>
        {kept && (
          <div>
            {kept}
            <span>{money(data.kept ?? 0)}</span>
          </div>
        )}
        <div>
          {paid}
          <span>{money(data.paid)}</span>
        </div>
        <div>
          {left}
          <span>{money(data.due - data.paid)}</span>
        </div>
      </div>
      {data.payments.length > 0 && (
        <details>
          <summary>
            {paid} : le détail ({data.payments.length})
          </summary>
          {shown.map((p, i) => (
            <div className="row" key={i}>
              <div>{new Date(p.at).toLocaleString("fr-FR")}</div>
              <strong>{money(p.amount)}</strong>
            </div>
          ))}
          {pager}
        </details>
      )}
    </>
  );
}
