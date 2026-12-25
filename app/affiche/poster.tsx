"use client";
import { Printer } from "lucide-react";
import { useState } from "react";
import "./poster.css";
export default function Poster({
  name,
  host,
  sample,
  code,
}: {
  name: string;
  host: string;
  sample: boolean;
  code: string;
}) {
  const [copies, choose] = useState(1);
  return (
    <>
      <div className="setup">
        <button className="ghost" onClick={() => history.back()}>
          Retour
        </button>
        <h2>{name}</h2>
        <div className="tabs">
          {[
            [1, "Une grande"],
            [4, "Quatre petites"],
          ].map(([n, label]) => (
            <button
              key={n}
              className={copies === n ? "active" : ""}
              aria-pressed={copies === n}
              onClick={() => choose(Number(n))}
            >
              {label}
            </button>
          ))}
        </div>
        <p>
          {copies === 1
            ? "Pour le comptoir ou la vitrine, sur une feuille A4."
            : "Pour les tables ou les sacs, à découper dans une feuille A4."}{" "}
          Essayez le code avec votre téléphone avant d’en imprimer beaucoup.
        </p>
        {sample && (
          <p className="notice">
            Restaurant d’exemple : cette affichette sert seulement d’essai.
          </p>
        )}
        <button className="cta" onClick={() => print()}>
          <Printer /> Imprimer ou enregistrer en PDF
        </button>
      </div>
      <div className={copies === 1 ? "sheet" : "sheet four"}>
        {Array.from({ length: copies }, (_, i) => (
          <div className="poster" key={i} aria-hidden={i > 0}>
            <div className="top">
              <img src="/yami.svg" alt="Yami" />
              <p>On vous livre à Ouaga</p>
            </div>
            <h1 className={name.length > 18 ? "long" : ""}>{name}</h1>
            <p>Scannez, choisissez, commandez.</p>
            <div
              className="code"
              role="img"
              aria-label={"QR code vers la page de " + name}
              dangerouslySetInnerHTML={{ __html: code }}
            />
            <p className="host">
              ou cherchez-nous sur <b>{host}</b>
            </p>
            <div className="foot">Payez en espèces à la livraison</div>
          </div>
        ))}
      </div>
    </>
  );
}
