"use client";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { useSend } from "./account";
import { api } from "./client";
type State = "off" | "on" | "blocked" | "iphone" | "unsupported";
const supported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
const device = async () =>
  supported()
    ? (await navigator.serviceWorker.getRegistration("/"))?.pushManager
        .getSubscription()
        .then((s) => s ?? null)
    : null;
// Rattache cet appareil au compte connecté : après une connexion ou un
// changement de mot de passe, le serveur a oublié l'ancien lien.
export async function linkDevice() {
  const s = await device();
  if (!s || Notification.permission !== "granted") return false;
  await api({ subscription: s.toJSON() }, "POST", "/api/push");
  return true;
}
// Un même navigateur n'a qu'un abonnement, partagé entre personnel et client.
async function register(url: string) {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const { key } = await api(undefined, "GET", url);
  const s =
    (await pushManager.getSubscription()) ??
    (await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    }));
  return s.toJSON();
}
export default function Alerts({ role }: { role: string }) {
  const [state, set] = useState<State>(),
    [tested, setTested] = useState("");
  const { send, busy, warn, alert } = useSend("/api/push");
  useEffect(() => {
    if (!supported())
      return set(
        /iPhone|iPad/.test(navigator.userAgent) ||
          (/Macintosh/.test(navigator.userAgent) &&
            navigator.maxTouchPoints > 1)
          ? "iphone"
          : "unsupported",
      );
    if (Notification.permission === "denied") return set("blocked");
    linkDevice().then(
      (on) => set(on ? "on" : "off"),
      () => set("off"),
    );
  }, []);
  async function enable() {
    warn("");
    try {
      const answer = await Notification.requestPermission();
      if (answer !== "granted")
        return set(answer === "denied" ? "blocked" : "off");
      if (await send({ subscription: await register("/api/push") })) set("on");
    } catch {
      warn("Activation impossible. Vérifiez la connexion et réessayez.");
    }
  }
  async function disable() {
    const s = await device();
    if (s) {
      if (!(await send({ endpoint: s.endpoint }, "DELETE"))) return;
      await s.unsubscribe();
    }
    setTested("");
    set("off");
  }
  async function test(delay: boolean) {
    setTested("");
    const s = await device();
    if (await send({ test: s?.endpoint ?? "", delay }))
      setTested(
        delay
          ? "Éteignez l’écran : l’essai arrive dans une minute."
          : "Essai envoyé : il doit s’afficher dans un instant.",
      );
  }
  if (!state) return null;
  return (
    <div className="card alerts">
      <strong>
        <Bell />
        {state === "on"
          ? "Notifications activées sur cet appareil"
          : "Recevoir les commandes, même écran éteint"}
      </strong>
      {state === "off" && (
        <button className="cta" disabled={busy} onClick={enable}>
          Activer les notifications
        </button>
      )}
      {state === "on" && (
        <div className="actions">
          <button className="ghost" disabled={busy} onClick={() => test(false)}>
            Tester
          </button>
          <button className="ghost" disabled={busy} onClick={disable}>
            Désactiver
          </button>
          <button className="ghost" disabled={busy} onClick={() => test(true)}>
            Tester écran éteint
          </button>
        </div>
      )}
      {tested && <p role="status">{tested}</p>}
      {state === "on" && role !== "courier" && (
        <p>
          {role === "kitchen"
            ? "Rappel si une commande attend votre réponse depuis 5 minutes, ou quand il est l’heure de la préparer."
            : "Rappel si une commande reste sans réponse depuis 5 minutes."}
        </p>
      )}
      {state === "blocked" && (
        <p>
          Les notifications de Yami sont bloquées. Autorisez-les dans les
          réglages du navigateur, puis rechargez la page.
        </p>
      )}
      {state === "iphone" && (
        <p>
          Sur iPhone : touchez Partager, puis « Sur l’écran d’accueil ». Ouvrez
          Yami avec cette icône, reconnectez-vous et activez les notifications.
        </p>
      )}
      {state === "unsupported" && (
        <p>
          Ce navigateur ne reçoit pas de notifications. Utilisez Chrome, ou
          gardez cet écran affiché.
        </p>
      )}
      {alert}
    </div>
  );
}
// Côté client : proposé dans « Mes commandes », rien si l'appareil ne peut pas.
export function Follow() {
  const [on, set] = useState<boolean>();
  const { send, busy, warn, alert } = useSend("/api/suivi");
  useEffect(() => {
    if (!supported() || Notification.permission === "denied") return;
    (async () => {
      const s = await device();
      const linked = !!s && localStorage.yamiSuivi === "1";
      if (linked) await api({ subscription: s.toJSON() }, "POST", "/api/suivi");
      set(linked);
    })().catch(() => set(false));
  }, []);
  if (on === undefined) return null;
  return (
    <div className="alerts">
      <button
        className="ghost"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={async () => {
          warn("");
          try {
            if (on) {
              const s = await device();
              if (s && !(await send({ endpoint: s.endpoint }, "DELETE")))
                return;
              localStorage.removeItem("yamiSuivi");
              return set(false);
            }
            const answer = await Notification.requestPermission();
            if (answer !== "granted")
              return warn(
                "Notifications non autorisées. Suivez votre commande ici.",
              );
            if (await send({ subscription: await register("/api/suivi") })) {
              localStorage.yamiSuivi = "1";
              set(true);
            }
          } catch {
            warn("Activation impossible. Vérifiez la connexion et réessayez.");
          }
        }}
      >
        <Bell />
        {on ? "Notifications activées" : "Me prévenir de l’avancement"}
      </button>
      {alert}
    </div>
  );
}
