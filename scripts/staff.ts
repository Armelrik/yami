// Secours en ligne de commande : npm run staff -- 70000000 admin
// Affiche un nouveau mot de passe et ferme les sessions du compte.
import { grant } from "../lib/accounts";
import { parsePhone } from "../lib/core";
const [input, role, shop] = process.argv.slice(2);
const phone = parsePhone(input);
if (
  !phone ||
  (role !== "admin" && role !== "courier" && role !== "kitchen") ||
  (role === "kitchen") !== !!shop
) {
  console.error(
    "Usage : npm run staff -- <8 chiffres> admin | courier | kitchen <identifiant du restaurant>",
  );
  process.exit(1);
}
grant(phone, role, shop ?? null).then((password) =>
  console.log(`${phone} · ${role} · mot de passe : ${password}`),
);
