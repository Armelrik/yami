import { handleCallback } from "@vercel/queue";
import { remind, testDevice } from "../../../lib/push";
import type { Message } from "../../../lib/queue";
import { firstTime, stillDue } from "../../../lib/reminders";
import { find } from "../../../lib/store";
// Appelée par la file de Vercel (vercel.json). Tout est revérifié en base : un
// message ancien, répété ou inventé ne fait rien partir.
const receive = handleCallback<Message>(
  async (message) => {
    if (message.kind === "essai") {
      const { account: id, role, endpoint } = message;
      await testDevice({ id, role }, endpoint);
      return;
    }
    if (message.kind !== "attente" && message.kind !== "debut") return;
    const found = await find(String(message.id));
    if (!found || !stillDue(message.kind, found.order)) return;
    if (!(await firstTime(message.kind, found.order.id))) return;
    const reached = await remind(found, message.kind);
    console.log("Rappel", message.kind, "appareils :", reached);
  },
  {
    retry: (_, { deliveryCount }) =>
      deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: 30 },
  },
);
export const POST = (req: Request) => receive(req);
