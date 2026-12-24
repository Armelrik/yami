"use client";
import { useState } from "react";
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
  const [message, say] = useState("");
  async function erase() {
    if (
      !confirm(
        "Effacer toutes les commandes passées chez les restaurants d’exemple, avec leurs avis ? Les vraies commandes restent. C’est définitif.",
      )
    )
      return;
    const r = await run({ action: "erase-trials" });
    if (r)
      say(
        `Commandes d’essai effacées : ${r.erased}.` +
          (r.check
            ? " Vérifiez Finances → Soldes : une remise ou un versement dépasse les vraies commandes."
            : ""),
      );
  }
  if (done === steps.length && !data.trials && !message) return null;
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
      {data.trials > 0 && (
        <>
          <button className="ghost" onClick={erase}>
            Effacer les commandes d’essai ({data.trials})
          </button>
          <small>
            Elles comptent dans les finances. À faire avant la vraie ouverture.
          </small>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
