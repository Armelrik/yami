// Messages différés, remis par Vercel à /api/rappels à l'heure dite. Hors de
// Vercel, il n'y a pas de file : les rappels ne partent pas.
export const TOPIC = "rappels";
export type Message =
  | { kind: "attente" | "debut"; id: string }
  | { kind: "essai"; account: string; role: string; endpoint: string };
export const canDelay = () => !!process.env.VERCEL;
export async function sendAt(at: number, message: Message, key: string) {
  if (!canDelay()) return;
  const { send } = await import("@vercel/queue");
  await send(TOPIC, message, {
    delaySeconds: Math.max(0, Math.round((at - Date.now()) / 1000)),
    idempotencyKey: key,
  });
}
