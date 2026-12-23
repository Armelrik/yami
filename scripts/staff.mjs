// Attribue un rôle : npm run staff -- 70000000 kitchen 0 | courier | client
import { neon } from "@neondatabase/serverless";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const [phone, role, shop] = process.argv.slice(2);
const kitchen = role === "kitchen";
if (
  !/^\d{8}$/.test(phone ?? "") ||
  !["kitchen", "courier", "client"].includes(role) ||
  kitchen !== /^[0-2]$/.test(shop ?? "")
) {
  console.error(
    "Usage : npm run staff -- <8 chiffres> kitchen <0 Chez Awa | 1 Le Maquis | 2 Chez Fati>\n        npm run staff -- <8 chiffres> courier | client",
  );
  process.exit(1);
}
const text =
  "INSERT INTO accounts(id,phone,role,restaurant,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT(phone) DO UPDATE SET role=excluded.role,restaurant=excluded.restaurant";
const params = [
  randomUUID(),
  "+226" + phone,
  role,
  kitchen ? Number(shop) : null,
  Date.now(),
];
if (process.env.DATABASE_URL)
  await neon(process.env.DATABASE_URL).query(text, params);
else {
  const file = process.env.YAMI_DB || ".data/demo.db";
  if (file === ".data/demo.db") mkdirSync(".data", { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  db.prepare(text.replace(/\$(\d+)/g, "?$1")).run(...params);
}
console.log(
  `Rôle ${role} attribué (${process.env.DATABASE_URL ? "Neon" : "SQLite local"}).`,
);
