import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Role } from "./access";
import { query } from "./db";
export type Account = {
  id: string;
  phone: string;
  role: Role;
  restaurant: number | null;
};
const MINUTE = 60000,
  HOUR = 60 * MINUTE;
export const SESSION_DAYS = 30;
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
// Numéro burkinabè, indicatif facultatif : renvoie +226XXXXXXXX ou null.
export function parsePhone(input: unknown) {
  if (typeof input !== "string" || input.length > 30) return null;
  const digits = input
    .replace(/[\s.\-]/g, "")
    .replace(/^(\+|00)?226(?=\d{8}$)/, "");
  return /^\d{8}$/.test(digits) ? "+226" + digits : null;
}
const toAccount = (r: Record<string, unknown>): Account => ({
  id: String(r.id),
  phone: String(r.phone),
  role: r.role as Role,
  restaurant: r.restaurant === null ? null : Number(r.restaurant),
});
// Un code par minute et cinq par heure et par numéro ; null si la limite est atteinte.
export async function createCode(phone: string, now = Date.now()) {
  const code = String(randomInt(1000000)).padStart(6, "0");
  const rows = await query(
    `INSERT INTO login_codes(phone,code,expires,attempts,sent,window_start,window_count)
     VALUES($1,$2,$3,0,$4,$4,1)
     ON CONFLICT(phone) DO UPDATE SET code=excluded.code,expires=excluded.expires,attempts=0,sent=excluded.sent,
       window_start=CASE WHEN login_codes.window_start<=$5 THEN excluded.window_start ELSE login_codes.window_start END,
       window_count=CASE WHEN login_codes.window_start<=$5 THEN 1 ELSE login_codes.window_count+1 END
     WHERE login_codes.sent<=$6 AND (login_codes.window_start<=$5 OR login_codes.window_count<5)
     RETURNING phone`,
    [
      phone,
      hash(phone + code),
      now + 5 * MINUTE,
      now,
      now - HOUR,
      now - MINUTE,
    ],
  );
  return rows.length ? code : null;
}
// Cinq essais par code, usage unique. Le code consommé reste en base, périmé,
// pour que la limite d'envoi continue de s'appliquer.
export async function checkCode(phone: string, code: string, now = Date.now()) {
  const [tried] = await query(
    "UPDATE login_codes SET attempts=attempts+1 WHERE phone=$1 AND attempts<5 AND expires>$2 RETURNING code",
    [phone, now],
  );
  const expected = hash(phone + code);
  if (tried?.code !== expected) return false;
  const used = await query(
    "UPDATE login_codes SET expires=0 WHERE phone=$1 AND code=$2 AND expires>$3 RETURNING phone",
    [phone, expected, now],
  );
  return used.length > 0;
}
export async function openSession(phone: string, now = Date.now()) {
  await query("DELETE FROM sessions WHERE expires<=$1", [now]);
  const [row] = await query(
    "INSERT INTO accounts(id,phone,created) VALUES($1,$2,$3) ON CONFLICT(phone) DO UPDATE SET phone=excluded.phone RETURNING id,phone,role,restaurant",
    [randomUUID(), phone, now],
  );
  const account = toAccount(row),
    token = randomBytes(32).toString("hex");
  await query(
    "INSERT INTO sessions(token,account_id,expires) VALUES($1,$2,$3)",
    [hash(token), account.id, now + SESSION_DAYS * 24 * HOUR],
  );
  return { account, token };
}
export async function readSession(token: string, now = Date.now()) {
  const [row] = await query(
    "SELECT a.id,a.phone,a.role,a.restaurant FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token=$1 AND s.expires>$2",
    [hash(token), now],
  );
  return row ? toAccount(row) : null;
}
export async function closeSession(token: string) {
  await query("DELETE FROM sessions WHERE token=$1", [hash(token)]);
}
