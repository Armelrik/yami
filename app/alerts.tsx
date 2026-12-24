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
export default function Alerts() {
  const [state, set] = useState<State>(),
    [tested, setTested] = useState(false);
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
      await navigator.serviceWorker.register("/sw.js");
      const { pushManager } = await navigator.serviceWorker.ready;
      const { key } = await api(undefined, "GET", "/api/push");
      await (await pushManager.getSubscription())?.unsubscribe();
      const s = await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      if (await send({ subscription: s.toJSON() })) set("on");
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
    setTested(false);
    set("off");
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
          <button
            className="ghost"
            disabled={busy}
            onClick={async () => {
              setTested(false);
              const s = await device();
              setTested(!!(await send({ test: s?.endpoint ?? "" })));
            }}
          >
            Tester
          </button>
          <button className="ghost" disabled={busy} onClick={disable}>
            Désactiver
          </button>
        </div>
      )}
      {tested && (
        <p role="status">Essai envoyé : il doit s’afficher dans un instant.</p>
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
