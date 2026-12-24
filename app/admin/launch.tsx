"use client";
import { Circle, CircleCheck } from "lucide-react";
import { isSample, launchSteps } from "../../lib/launch";
import type { Data } from "./admin";
import type { Send } from "./forms";
// Disparaît d'elle-même une fois tout réglé.
export default function Launch({ data, run }: { data: Data; run: Send }) {
  const steps = launchSteps(data),
    samples = data.restaurants.filter(isSample),
    on = samples.some((r) => r.enabled),
    done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <details className="launch" open>
      <summary>
        Avant l’ouverture · {done} sur {steps.length}
      </summary>
      {steps.map((s) =>
        s.done ? (
          <p key={s.name}>
            <CircleCheck aria-label="Fait" />
            {s.name}
          </p>
        ) : (
          <a key={s.name} href={"#" + s.to}>
            <Circle aria-label="À faire" />
            <span>
              <strong>{s.name}</strong>
              {s.detail}
            </span>
          </a>
        ),
      )}
      {samples.length > 0 && (
        <>
          <button
            className="ghost"
            onClick={() => run({ action: "demo", value: !on })}
          >
            {on ? "Fermer la démo" : "Ouvrir la démo"}
          </button>
          <small>
            {on
              ? "Les exemples acceptent des commandes d’essai, signalées comme telles aux clients."
              : "Ouvre les restaurants d’exemple pour essayer une commande."}
          </small>
        </>
      )}
    </details>
  );
}
