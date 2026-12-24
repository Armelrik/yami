"use client";
import { X } from "lucide-react";
import { money } from "../../lib/core";
import { MAX_CHOICES, MAX_GROUPS, type Group } from "../../lib/options";
export const describe = (groups: Group[]) =>
  groups
    .map(
      (g) =>
        `${g.name} (${g.kind === "one" ? "un choix" : "facultatif"}) : ` +
        g.choices
          .map((c) => c.name + (c.price ? " +" + money(c.price) : ""))
          .join(", "),
    )
    .join(" · ");
// Tailles, accompagnements et suppléments, dans le formulaire d'un plat.
export default function Options({
  value,
  change,
}: {
  value: Group[];
  change: (groups: Group[]) => void;
}) {
  const set = (i: number, part: Partial<Group>) =>
    change(value.map((g, n) => (n === i ? { ...g, ...part } : g)));
  const blank = { name: "", price: 0 };
  return (
    <>
      {value.map((g, i) => {
        const edit = (n: number, part: object) =>
          set(i, {
            choices: g.choices.map((c, m) => (m === n ? { ...c, ...part } : c)),
          });
        return (
          <fieldset className="group" key={i}>
            <legend>Choix {i + 1}</legend>
            <input
              aria-label={`Titre du choix ${i + 1}`}
              placeholder="Taille, sauce, suppléments…"
              required
              maxLength={40}
              value={g.name}
              onChange={(e) => set(i, { name: e.target.value })}
            />
            <select
              aria-label={`Type du choix ${i + 1}`}
              value={g.kind}
              onChange={(e) =>
                set(i, { kind: e.target.value as Group["kind"] })
              }
            >
              <option value="one">Un seul, obligatoire</option>
              <option value="many">Plusieurs, facultatif</option>
            </select>
            {g.choices.map((c, n) => (
              <div className="row" key={n}>
                <input
                  aria-label={`Choix ${i + 1}, proposition ${n + 1}`}
                  placeholder="Nom"
                  required
                  maxLength={40}
                  value={c.name}
                  onChange={(e) => edit(n, { name: e.target.value })}
                />
                <input
                  aria-label={`Choix ${i + 1}, supplément ${n + 1} en F CFA`}
                  type="number"
                  min={0}
                  max={100000}
                  required
                  value={Number.isNaN(c.price) ? "" : c.price}
                  onChange={(e) => edit(n, { price: e.target.valueAsNumber })}
                />
                <button
                  type="button"
                  aria-label={`Retirer la proposition ${n + 1}`}
                  disabled={g.choices.length === 1}
                  onClick={() =>
                    set(i, { choices: g.choices.filter((_, m) => m !== n) })
                  }
                >
                  <X />
                </button>
              </div>
            ))}
            <small>Le montant s’ajoute au prix du plat, 0 si inclus.</small>
            <div className="actions">
              {g.choices.length < MAX_CHOICES && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => set(i, { choices: [...g.choices, blank] })}
                >
                  Ajouter une proposition
                </button>
              )}
              <button
                type="button"
                className="ghost"
                onClick={() => change(value.filter((_, n) => n !== i))}
              >
                Retirer ce choix
              </button>
            </div>
          </fieldset>
        );
      })}
      {value.length < MAX_GROUPS && (
        <button
          type="button"
          className="ghost"
          onClick={() =>
            change([...value, { name: "", kind: "one", choices: [blank] }])
          }
        >
          Ajouter une taille ou un supplément
        </button>
      )}
    </>
  );
}
