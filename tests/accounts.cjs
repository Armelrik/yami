// Client, cuisine et livreur connectés dans trois navigateurs distincts.
// Prérequis : codes à l'écran, et rôles 70000001 kitchen 1, 70000002 courier.
const { chromium } = require("playwright-core");
const BASE = process.env.BASE_URL || "http://localhost:3000";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const open = async (phone, path) => {
      const context = await b.newContext({
        viewport: { width: 390, height: 900 },
      });
      const p = await context.newPage();
      p.setDefaultTimeout(10000);
      p.on("pageerror", (e) => {
        throw e;
      });
      p.tap = (name) => p.getByRole("button", { name }).first().click();
      await p.goto(BASE + path, { waitUntil: "networkidle" });
      if (path === "/") await p.tap("Mon profil");
      else await p.getByText("Connexion du personnel").click();
      await p.getByLabel("Numéro de téléphone").fill(phone);
      await p.tap("Recevoir un code");
      const text = await p.getByText(/Code : \d{6}/).textContent();
      await p.getByLabel("Code", { exact: true }).fill(text.match(/\d{6}/)[0]);
      await p.tap("Se connecter");
      await p.getByText("Se déconnecter").waitFor();
      return p;
    };
    const client = await open("70000009", "/");
    await client.tap("Fermer");
    await client.tap("Ajouter Poulet");
    await client.tap("Remplacer");
    await client.tap("Panier");
    await client.tap("Commander");
    await client.tap("Valider la commande");
    const title = await client
      .getByText(/Commande reçue · #/)
      .first()
      .textContent();
    const card = (p) =>
      p.getByRole("article").filter({ hasText: title.match(/#\w+/)[0] });
    const kitchen = await open("70000001", "/pro");
    await card(kitchen).getByText("Accepter").click();
    await card(kitchen).getByText("Marquer prête").click();
    const courier = await open("70000002", "/pro");
    if (await card(courier).getByText("+22670000009").count())
      throw Error("Téléphone visible avant la prise en charge");
    await card(courier).getByText("Récupérer la commande").click();
    await card(courier).getByText("+22670000009").waitFor();
    if (process.env.SHOT) await courier.screenshot({ path: process.env.SHOT });
    await card(courier).getByText("Marquer livrée").click();
    await client.getByText("Livrée · " + title.match(/#\w+/)[0]).waitFor();
    console.log("comptes ok");
  } finally {
    await b.close();
  }
})();
