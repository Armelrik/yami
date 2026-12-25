import assert from "node:assert/strict";
import { test } from "node:test";
import { hour, postponed, type OrderEvent } from "./flow";
import {
  bookable,
  readyFor,
  slots,
  startAt,
  stateLabel,
  validSlot,
  waits,
} from "./later";
const at = (clock: string) => Date.parse(`2026-03-10T${clock}:00Z`);
const list = (hours: string, now: string) => slots(hours, at(now)).map(hour);
test("créneaux : demi-heures du jour, dans les horaires", () => {
  assert.deepEqual(list("11:00-14:00", "10:05"), [
    "12:00",
    "12:30",
    "13:00",
    "13:30",
    "14:00",
  ]);
  assert.deepEqual(list("11:00-14:00", "12:31"), ["14:00"]);
  assert.deepEqual(list("11:00-14:00", "13:05"), []);
  assert.deepEqual(list("", "21:40"), ["23:00", "23:30"]);
  assert.deepEqual(list("", "23:10"), []);
  // Une plage qui passe minuit s'arrête au soir même.
  assert.deepEqual(list("21:00-02:00", "20:00"), [
    "22:00",
    "22:30",
    "23:00",
    "23:30",
  ]);
});
test("créneau reçu : ni libre, ni passé", () => {
  const ok = (v: unknown, now: string) => validSlot("11:00-14:00", v, at(now));
  assert.ok(ok(at("12:30"), "10:00"));
  assert.ok(ok(at("12:30"), "11:38"));
  assert.ok(!ok(at("12:30"), "11:45"));
  assert.ok(!ok(at("12:31"), "10:00"));
  assert.ok(!ok(at("15:00"), "10:00"));
  assert.ok(!ok(at("12:30") + 86400000, "10:00"));
  assert.ok(!ok("12:30", "10:00"));
});
test("un restaurant pas encore ouvert prend les commandes du jour", () => {
  const shop = { enabled: true, open: false, hours: "11:00-14:00" };
  assert.ok(bookable(shop, at("09:00")));
  assert.ok(!bookable(shop, at("20:00")));
  assert.ok(!bookable({ ...shop, enabled: false }, at("09:00")));
  assert.ok(!bookable({ ...shop, open: true }, at("12:00")));
});
test("préparation : prête avant la livraison, et classée à son heure", () => {
  assert.equal(hour(readyFor(at("12:30"), at("10:00"))), "12:00");
  assert.equal(hour(readyFor(at("12:30"), at("12:10"))), "12:25");
  const wanted = at("12:30"),
    time = at("10:00");
  const events: OrderEvent[] = [
    { status: "acceptee", at: time, ready: at("12:00") },
  ];
  assert.equal(startAt({ time, wanted, events: [] }), time);
  assert.equal(startAt({ time, wanted, events }), at("11:30"));
  assert.equal(startAt({ time, events }), time);
  assert.ok(waits({ time, wanted, events }, at("11:29")));
  assert.ok(!waits({ time, wanted, events }, at("11:30")));
  assert.equal(
    stateLabel({ time, wanted: Date.now() + 7200000, events }),
    "Acceptée",
  );
  assert.equal(stateLabel({ time, wanted, events }), "En préparation");
  // Le délai de deux heures part de l'heure prévue, pas de l'acceptation.
  assert.equal(postponed(events, at("12:01")), null);
  assert.equal(postponed(events, at("12:01"), wanted), at("12:11"));
});
