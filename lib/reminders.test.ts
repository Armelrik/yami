import assert from "node:assert/strict";
import { test } from "node:test";
import type { TrackedOrder } from "./core";
import { hour, type OrderEvent } from "./flow";
process.env.YAMI_DB = ":memory:";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const at = (clock: string) => Date.parse(`2026-03-10T${clock}:00Z`);
const make = (events: OrderEvent[], wanted?: number) =>
  ({ time: at("09:00"), events, wanted }) as TrackedOrder;
test("rappel de réponse : cinq minutes, ou à l’ouverture", async () => {
  const { answerBy } = await import("./reminders");
  const by = (hours: string, now: string) => hour(answerBy(hours, at(now)));
  assert.equal(by("", "09:00"), "09:05");
  assert.equal(by("11:00-22:30", "12:00"), "12:05");
  assert.equal(by("11:30-22:30", "09:00"), "11:30");
  assert.equal(by("11:00-22:30", "10:58"), "11:03");
  assert.equal(by("11:00-22:30", "22:31"), "22:36");
  assert.equal(by("18:00-02:00", "01:00"), "01:05");
});
test("rappel programmé selon l’étape, sans objet si la commande avance", async () => {
  const { nextReminder, stillDue, firstTime } = await import("./reminders");
  const accepted: OrderEvent[] = [{ status: "acceptee", at: at("09:10") }];
  const next = (o: TrackedOrder, now: string) => {
    const r = nextReminder(o, "", at(now));
    return r && r.kind + " " + hour(r.at);
  };
  assert.equal(next(make([]), "09:00"), "attente 09:05");
  assert.equal(next(make(accepted), "09:10"), null);
  assert.equal(next(make(accepted, at("12:30")), "09:10"), "debut 11:30");
  assert.equal(next(make(accepted, at("12:30")), "11:45"), null);
  assert.ok(stillDue("attente", make([])));
  assert.ok(!stillDue("attente", make(accepted)));
  assert.ok(stillDue("debut", make(accepted)));
  assert.ok(
    !stillDue("debut", make([...accepted, { status: "prete", at: 1 }])),
  );
  assert.ok(await firstTime("debut", "a"));
  assert.ok(!(await firstTime("debut", "a")));
  assert.ok(await firstTime("attente", "a"));
});
