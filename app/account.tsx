"use client";
import { useEffect, useState } from "react";
import { restaurants } from "../lib/core";
import type { Role } from "../lib/access";
export type Me = { phone: string; role: Role; restaurant: number | null };
// undefined : chargement ; null : invité.
export function useAccount() {
  const [me, setMe] = useState<Me | null>();
  useEffect(() => {
    fetch("/api/session")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setMe(d.account))
      .catch(() => setMe(null));
  }, []);
  return [me, setMe] as const;
}
const describe = (me: Me) =>
  me.role === "kitchen"
    ? "Cuisine · " + restaurants[me.restaurant ?? -1]
    : me.role === "courier"
      ? "Livreur"
      : "Client";
export default function AccountBox({
  me,
  onChange,
}: {
  me: Me | null | undefined;
  onChange: (me: Me | null) => void;
}) {
  const [phone, setPhone] = useState(""),
    [sent, setSent] = useState<{ screenCode?: string }>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function send(method: string, body?: object) {
    wait(true);
    warn("");
    try {
      const res = await fetch("/api/session", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      return data;
    } catch (e) {
      warn(
        e instanceof Error &&
          !(e instanceof TypeError || e instanceof SyntaxError) &&
          e.message
          ? e.message
          : "Connexion impossible. Réessayez.",
      );
    } finally {
      wait(false);
    }
  }
  if (me === undefined) return <p>Chargement…</p>;
  const alert = error && <p role="alert">{error}</p>;
  if (me)
    return (
      <div className="account">
        <strong>{me.phone}</strong>
        <small>{describe(me)}</small>
        <button
          className="ghost"
          disabled={busy}
          onClick={async () => {
            if (await send("DELETE")) onChange(null);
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
        if (!sent) return setSent(await send("POST", { phone }));
        const code = String(new FormData(e.currentTarget).get("code"));
        const data = await send("POST", { phone, code });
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
