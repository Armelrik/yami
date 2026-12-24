"use client";
import { useEffect, useState } from "react";
import type { Role } from "../lib/access";
import { linkDevice } from "./alerts";
import { api, reason } from "./client";
export type Me = { phone: string; role: Role; restaurant: string | null };
type Session = { account: Me | null; sms: boolean };
// undefined : chargement ; null : invité.
export function useAccount() {
  const [me, setMe] = useState<Me | null>(),
    [sms, setSms] = useState(false);
  useEffect(() => {
    api(undefined, "GET", "/api/session")
      .then((d: Session) => {
        setMe(d.account);
        setSms(d.sms);
      })
      .catch(() => setMe(null));
  }, []);
  return [me, setMe, sms] as const;
}
export const roles: Record<Role, string> = {
  client: "Client",
  kitchen: "Restaurant",
  courier: "Livreur",
  admin: "Administrateur",
};
// Envoi de formulaire : état d'attente et message d'erreur communs.
export function useSend(url: string) {
  const [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function send(body: object, method = "POST") {
    wait(true);
    warn("");
    try {
      return await api(body, method, url);
    } catch (e) {
      warn(reason(e) ?? "Connexion impossible. Réessayez.");
    } finally {
      wait(false);
    }
  }
  return { send, busy, warn, alert: error && <p role="alert">{error}</p> };
}
// Connexion du personnel, ou création du premier administrateur avec setup.
export function StaffLogin({
  setup,
  onChange,
}: {
  setup?: string;
  onChange: (me: Me) => void;
}) {
  const { send, busy, alert } = useSend("/api/session");
  return (
    <form
      className="account"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const data = await send({
          phone: f.get("phone"),
          password: f.get("password"),
          setup,
        });
        if (data) onChange(data.account);
      }}
    >
      Numéro de téléphone
      <input
        name="phone"
        aria-label="Numéro de téléphone"
        type="tel"
        autoComplete="username"
        placeholder="70 00 00 00"
        required
      />
      {setup
        ? "Choisissez un mot de passe (10 caractères minimum)"
        : "Mot de passe"}
      <input
        name="password"
        aria-label="Mot de passe"
        type="password"
        autoComplete={setup ? "new-password" : "current-password"}
        minLength={setup ? 10 : undefined}
        required
      />
      <button className="cta" disabled={busy}>
        {setup ? "Créer l’administrateur" : "Se connecter"}
      </button>
      {alert}
    </form>
  );
}
export function PasswordForm() {
  const { send, busy, alert } = useSend("/api/session"),
    [done, finish] = useState(false);
  return (
    <details>
      <summary>Changer mon mot de passe</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          finish(false);
          if (
            await send(
              { current: f.get("current"), password: f.get("password") },
              "PATCH",
            )
          ) {
            form.reset();
            finish(true);
            linkDevice().catch(() => {});
          }
        }}
      >
        Mot de passe actuel
        <input
          name="current"
          aria-label="Mot de passe actuel"
          type="password"
          autoComplete="current-password"
          required
        />
        Nouveau mot de passe (10 caractères minimum)
        <input
          name="password"
          aria-label="Nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
        <button className="cta" disabled={busy}>
          Enregistrer
        </button>
        {done && <p role="status">Mot de passe changé.</p>}
        {alert}
      </form>
    </details>
  );
}
export default function AccountBox({
  me,
  onChange,
}: {
  me: Me | null | undefined;
  onChange: (me: Me | null) => void;
}) {
  const [phone, setPhone] = useState(""),
    [sent, setSent] = useState<{ screenCode?: string }>();
  const { send, busy, warn, alert } = useSend("/api/session");
  if (me === undefined) return <p>Chargement…</p>;
  if (me)
    return (
      <div className="account">
        <strong>{me.phone}</strong>
        <small>{roles[me.role]}</small>
        <button
          className="ghost"
          disabled={busy}
          onClick={async () => {
            if (await send({}, "DELETE")) onChange(null);
          }}
        >
          Se déconnecter
        </button>
        {alert}
      </div>
    );
  return (
    <form
      className="account"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!sent) return setSent(await send({ phone }));
        const code = String(new FormData(e.currentTarget).get("code"));
        const data = await send({ phone, code });
        if (data) {
          setSent(undefined);
          onChange(data.account);
        }
      }}
    >
      {sent ? (
        <>
          Code reçu au {phone}
          <input
            key="code"
            name="code"
            aria-label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
          />
          {sent.screenCode && <p>Test local · Code : {sent.screenCode}</p>}
        </>
      ) : (
        <>
          Numéro de téléphone
          <input
            key="phone"
            name="phone"
            aria-label="Numéro de téléphone"
            type="tel"
            autoComplete="tel"
            placeholder="70 00 00 00"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </>
      )}
      <button className="cta" disabled={busy}>
        {sent ? "Se connecter" : "Recevoir un code"}
      </button>
      {sent && (
        <button
          type="button"
          className="ghost"
          onClick={() => {
            setSent(undefined);
            warn("");
          }}
        >
          Changer de numéro
        </button>
      )}
      {alert}
    </form>
  );
}
