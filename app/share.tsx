"use client";
import { Share2 } from "lucide-react";
import { useState } from "react";
// Ouvre le partage du téléphone (WhatsApp…) ; sinon copie le lien.
export default function Share({
  id,
  name,
  label = "Partager",
}: {
  id: string;
  name: string;
  label?: string;
}) {
  const [message, say] = useState("");
  async function share() {
    const url = location.origin + "/restaurant/" + id;
    say("");
    if (navigator.share)
      try {
        return await navigator.share({
          title: name + " • Yami",
          text: `Commandez chez ${name} sur Yami`,
          url,
        });
      } catch (e) {
        // Partage refermé par la personne : rien à signaler.
        if ((e as Error).name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(url);
      say("Lien copié. Collez-le dans WhatsApp.");
    } catch {
      say(url);
    }
  }
  return (
    <div className="share">
      <button type="button" className="ghost" onClick={share}>
        <Share2 /> {label}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
