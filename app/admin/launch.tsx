"use client";
import { Circle, CircleCheck } from "lucide-react";
import { launchSteps } from "../../lib/launch";
import type { Data } from "./admin";
// Disparaît d'elle-même une fois tout réglé.
export default function Launch({ data }: { data: Data }) {
  const steps = launchSteps(data),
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
    </details>
  );
}
