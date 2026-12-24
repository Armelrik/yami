"use client";
import { useState } from "react";
import { money, type Dish } from "../lib/core";
import { cartKey, readKey, type Picks } from "../lib/options";
// Choix d'un plat et bouton d'ajout ; le premier choix obligatoire est coché.
export default function Order({
  dish,
  open,
  add,
}: {
  dish: Dish;
  open: boolean;
  add: (key: string) => void;
}) {
  const [picks, pick] = useState<Picks>(() =>
    Object.fromEntries(
      dish.options.map((g) => [
        g.name,
        g.kind === "one" ? [g.choices[0].name] : [],
      ]),
    ),
  );
  const key = cartKey(dish, picks);
  return (
    <>
      {dish.options.map((g) => (
        <fieldset className="choices" key={g.name}>
          <legend>{g.name}</legend>
          <small>
            {g.kind === "one" ? "Un choix" : "Facultatif, plusieurs possibles"}
          </small>
          {g.choices.map((c) => (
            <label key={c.name}>
              <input
                type={g.kind === "one" ? "radio" : "checkbox"}
                name={g.name}
                checked={picks[g.name].includes(c.name)}
                onChange={(e) =>
                  pick({
                    ...picks,
                    [g.name]:
                      g.kind === "one"
                        ? [c.name]
                        : e.target.checked
                          ? [...picks[g.name], c.name]
                          : picks[g.name].filter((n) => n !== c.name),
                  })
                }
              />
              {c.name}
              {c.price > 0 && <span>+{money(c.price)}</span>}
            </label>
          ))}
        </fieldset>
      ))}
      <button
        className="cta"
        disabled={!dish.available || !open}
        onClick={() => add(key)}
      >
        {!open
          ? "Restaurant fermé"
          : dish.available
            ? "Ajouter · " + money(readKey(dish, key)!.price)
            : "Épuisé"}
      </button>
    </>
  );
}
