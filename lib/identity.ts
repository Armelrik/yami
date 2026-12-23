import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { hash, readSession, SESSION_DAYS } from "./accounts";
const options = () => ({
  httpOnly: true,
  secure: process.env.VERCEL === "1",
  sameSite: "strict" as const,
  maxAge: 86400 * SESSION_DAYS,
  path: "/",
});
export async function currentAccount() {
  const token = (await cookies()).get("yami_session")?.value;
  return token ? readSession(token) : null;
}
export async function sessionToken() {
  return (await cookies()).get("yami_session")?.value;
}
export async function setSession(token: string | null) {
  const jar = await cookies();
  if (token) jar.set("yami_session", token, options());
  else jar.delete("yami_session");
}
export async function guestId() {
  const jar = await cookies();
  let token = jar.get("yami_demo")?.value;
  if (!token) {
    token = randomBytes(32).toString("hex");
    jar.set("yami_demo", token, options());
  }
  return hash(token);
}
// Sur Vercel, x-real-ip est posé par la plateforme.
export const clientIp = (req: Request) =>
  req.headers.get("x-real-ip") ??
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
  "local";
