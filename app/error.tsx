"use client";
import Shell from "./shell";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Shell title="Service indisponible">
      <h2>Service momentanément indisponible</h2>
      <p>Réessayez dans un instant.</p>
      <button className="ghost" onClick={reset}>
        Réessayer
      </button>
    </Shell>
  );
}
