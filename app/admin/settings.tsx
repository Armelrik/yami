"use client";
import { useState } from "react";
import type { Settings } from "../../lib/core";
import { roles } from "../account";
import type { Data } from "./admin";
import type { Send } from "./forms";
import { usePages } from "./pager";
export function Staff({ data, run }: { data: Data; run: Send }) {
  const [role, pick] = useState("kitchen"),
    [access, give] = useState<{ phone: string; password: string }>();
  const { shown, pager } = usePages(data.staff, "Pages de l’équipe");
  return (
    <>
      <h2>Équipe</h2>
      {access && (
        <p className="notice" role="status">
          Accès de {access.phone} · Mot de passe :{" "}
          <code>{access.password}</code>
          <br />
          Notez-le maintenant, il ne sera plus affiché. Connexion sur /pro.
        </p>
      )}
      {shown.map((s) => (
        <article key={s.id}>
          <div className="row">
            <div>
              <strong>{s.name || s.phone}</strong>
              {s.name && s.phone + " · "}
              {roles[s.role]}
              {s.restaurant &&
                " · " +
                  (data.restaurants.find((r) => r.id === s.restaurant)?.name ??
                    "Restaurant retiré")}
            </div>
            <button
              className="ghost"
              onClick={() => {
                if (confirm(`Retirer l’accès de ${s.phone} ?`))
                  run({ action: "revoke", id: s.id });
              }}
            >
              Retirer
            </button>
          </div>
          <details>
            <summary>
              {s.name ? "Changer le prénom" : "Ajouter le prénom"}
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run({
                  action: "staff-name",
                  id: s.id,
                  name: new FormData(e.currentTarget).get("name"),
                });
              }}
            >
              <input
                name="name"
                aria-label={"Prénom de " + s.phone}
                required
                maxLength={40}
                defaultValue={s.name}
              />
              <button className="ghost">Enregistrer</button>
            </form>
          </details>
        </article>
      ))}
      {pager}
      <h3 style={{ marginTop: "1.5rem" }}>Créer ou renouveler un accès</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          const result = await run({
            action: "staff",
            phone: f.get("phone"),
            role,
            restaurant: f.get("restaurant"),
            name: f.get("name"),
          });
          if (result) {
            give(result);
            form.reset();
          }
        }}
      >
        Téléphone
        <input name="phone" aria-label="Téléphone" type="tel" required />
        Rôle
        <select
          aria-label="Rôle"
          value={role}
          onChange={(e) => pick(e.target.value)}
        >
          {(["kitchen", "courier", "admin"] as const).map((r) => (
            <option key={r} value={r}>
              {roles[r]}
            </option>
          ))}
        </select>
        {role === "kitchen" && (
          <>
            Restaurant
            <select name="restaurant" aria-label="Restaurant" required>
              {data.restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </>
        )}
        Prénom{role !== "courier" && " (facultatif)"}
        <input
          name="name"
          aria-label="Prénom"
          maxLength={40}
          required={role === "courier"}
        />
        {role === "courier" && (
          <small>
            Le client voit ce prénom et ce numéro pendant la livraison.
          </small>
        )}
        <button className="cta">Créer l’accès</button>
      </form>
    </>
  );
}
// Livraison et contact se règlent à part, mais s'enregistrent ensemble.
export function Options({
  settings: s,
  part,
  run,
}: {
  settings: Settings;
  part: "livraison" | "contact";
  run: Send;
}) {
  const [done, finish] = useState(false);
  const field = (name: keyof Settings, label: string, type = "text") => (
    <>
      {label}
      <input
        name={name}
        aria-label={label}
        type={type}
        min={type === "number" ? 0 : undefined}
        required={type === "number"}
        defaultValue={String(s[name])}
      />
    </>
  );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        finish(false);
        finish(
          !!(await run({
            ...s,
            ...f,
            ...(part === "livraison" && {
              delivery: Number(f.delivery),
              service: Number(f.service),
              minimum: Number(f.minimum),
            }),
            action: "settings",
          })),
        );
      }}
    >
      {part === "livraison" ? (
        <>
          <h2>Livraison</h2>
          {field("delivery", "Frais de livraison (F CFA)", "number")}
          {field("service", "Frais de service (F CFA)", "number")}
          {field(
            "minimum",
            "Minimum de plats par commande, 0 si aucun (F CFA)",
            "number",
          )}
          {field("eta", "Délai annoncé, par exemple 30 à 45 min")}
          <p>
            Ces frais valent partout, sauf exception :{" "}
            <a href="#reglages/quartiers">prix par quartier</a>.
          </p>
        </>
      ) : (
        <>
          <h2>Contact</h2>
          <p>Affiché en bas du site et dans les mentions légales.</p>
          {field("editor", "Nom ou société éditrice")}
          {field("phone", "Téléphone de contact", "tel")}
          {field("email", "E-mail de contact", "email")}
          {field("address", "Adresse")}
        </>
      )}
      <button className="cta">Enregistrer</button>
      {done && <p role="status">Réglages enregistrés.</p>}
    </form>
  );
}
