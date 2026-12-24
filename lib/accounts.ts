import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { Role } from "./access";
import { query } from "./db";
export type Account = {
  id: string;
  phone: string;
  role: Role;
  restaurant: string | null;
};
const MINUTE = 60000,
  HOUR = 60 * MINUTE;
export const SESSION_DAYS = 30;
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const toAccount = (r: Record<string, unknown>): Account => ({
  id: String(r.id),
  phone: String(r.phone),
  role: r.role as Role,
  restaurant: (r.restaurant_id as string | null) ?? null,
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
const columns = "a.id,a.phone,a.role,s.restaurant_id";
async function byPhone(phone: string) {
  const [row] = await query(
    `SELECT ${columns},s.password FROM accounts a LEFT JOIN staff_access s ON s.account_id=a.id WHERE a.phone=$1`,
    [phone],
  );
  return row;
}
export async function openSession(phone: string, now = Date.now()) {
  await query("DELETE FROM sessions WHERE expires<=$1", [now]);
  await query(
    "INSERT INTO accounts(id,phone,created) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
    [randomUUID(), phone, now],
  );
  const account = toAccount(await byPhone(phone)),
    token = randomBytes(32).toString("hex");
  await query(
    "INSERT INTO sessions(token,account_id,expires) VALUES($1,$2,$3)",
    [hash(token), account.id, now + SESSION_DAYS * 24 * HOUR],
  );
  return { account, token };
}
export async function readSession(token: string, now = Date.now()) {
  const [row] = await query(
    `SELECT ${columns} FROM sessions t JOIN accounts a ON a.id=t.account_id LEFT JOIN staff_access s ON s.account_id=a.id WHERE t.token=$1 AND t.expires>$2`,
    [hash(token), now],
  );
  return row ? toAccount(row) : null;
}
// Se déconnecter coupe aussi les notifications de l'appareil. Une session
// simplement expirée les laisse : un restaurant ne doit pas rater de commande.
export async function closeSession(token: string) {
  await query(
    "DELETE FROM client_devices WHERE endpoint IN (SELECT endpoint FROM push_devices WHERE session=$1)",
    [hash(token)],
  );
  await query("DELETE FROM push_devices WHERE session=$1", [hash(token)]);
  await query("DELETE FROM sessions WHERE token=$1", [hash(token)]);
}
// Mots de passe du personnel.
const derive = promisify(scrypt) as (
  password: string,
  salt: string,
  size: number,
) => Promise<Buffer>;
async function seal(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt, 32)).toString("hex");
}
export const validPassword = (p: unknown): p is string =>
  typeof p === "string" && p.length >= 10 && p.length <= 200;
export async function checkPassword(phone: string, password: string) {
  const row = await byPhone(phone);
  // Même durée de calcul que le compte existe ou non.
  const [salt, key] = String(row?.password ?? "x:" + "0".repeat(64)).split(":");
  const same = timingSafeEqual(
    await derive(password, salt, 32),
    Buffer.from(key, "hex"),
  );
  return same && !!row?.password && row.role !== "client";
}
export async function setPassword(id: string, password: string) {
  await query("UPDATE staff_access SET password=$1 WHERE account_id=$2", [
    await seal(password),
    id,
  ]);
  await query("DELETE FROM push_devices WHERE account_id=$1", [id]);
  await query("DELETE FROM sessions WHERE account_id=$1", [id]);
}
// Attribue un rôle avec un nouveau mot de passe et ferme les sessions ouvertes.
export async function grant(
  phone: string,
  role: Role,
  restaurant: string | null,
  password: string = randomBytes(9).toString("base64url"),
  name: string | null = null,
) {
  await query(
    "INSERT INTO accounts(id,phone,created) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
    [randomUUID(), phone, Date.now()],
  );
  const { id } = await byPhone(phone);
  await query(
    "INSERT INTO staff_access(account_id,password,restaurant_id,name) VALUES($1,$2,$3,$4) ON CONFLICT(account_id) DO UPDATE SET password=excluded.password,restaurant_id=excluded.restaurant_id,name=coalesce(excluded.name,staff_access.name)",
    [String(id), await seal(password), restaurant, name],
  );
  await query("UPDATE accounts SET role=$1 WHERE id=$2", [role, String(id)]);
  await query("DELETE FROM push_devices WHERE account_id=$1", [String(id)]);
  await query("DELETE FROM sessions WHERE account_id=$1", [String(id)]);
  return password;
}
export async function revoke(id: string) {
  await query("UPDATE accounts SET role='client' WHERE id=$1", [id]);
  await query("DELETE FROM staff_access WHERE account_id=$1", [id]);
  await query("DELETE FROM push_devices WHERE account_id=$1", [id]);
  await query("DELETE FROM sessions WHERE account_id=$1", [id]);
}
// Le prénom, montré aux clients pour un livreur, se change sans mot de passe.
export const rename = (id: string, name: string) =>
  query("UPDATE staff_access SET name=$1 WHERE account_id=$2", [name, id]);
export async function listStaff() {
  const rows = await query(
    `SELECT ${columns},s.name FROM accounts a JOIN staff_access s ON s.account_id=a.id WHERE a.role<>'client' ORDER BY a.role,a.phone`,
  );
  return rows.map((r) => ({ ...toAccount(r), name: String(r.name ?? "") }));
}
// Le lien d'installation ne vaut que tant qu'aucun administrateur n'existe.
export async function needsSetup() {
  if (!process.env.SETUP_TOKEN) return false;
  const rows = await query(
    "SELECT 1 AS found FROM accounts WHERE role='admin' LIMIT 1",
  );
  return !rows.length;
}
export const setupMatches = (token: unknown) =>
  typeof token === "string" &&
  !!process.env.SETUP_TOKEN &&
  hash(token) === hash(process.env.SETUP_TOKEN);
// Compteur par période fixe ; faux une fois le maximum dépassé.
export async function underLimit(
  name: string,
  max: number,
  minutes: number,
  now = Date.now(),
) {
  const [row] = await query(
    `INSERT INTO rate_limits(name,hits,expires) VALUES($1,1,$2)
     ON CONFLICT(name) DO UPDATE SET
       hits=CASE WHEN rate_limits.expires<=$3 THEN 1 ELSE rate_limits.hits+1 END,
       expires=CASE WHEN rate_limits.expires<=$3 THEN excluded.expires ELSE rate_limits.expires END
     RETURNING hits`,
    [hash(name), now + minutes * MINUTE, now],
  );
  return Number(row.hits) <= max;
}
