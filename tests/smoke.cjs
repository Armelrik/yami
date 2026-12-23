// Parcours complet sur une base locale neuve, sans administrateur.
// Serveur : SETUP_TOKEN=test YAMI_DB=<fichier neuf> npm start
const { chromium } = require("playwright-core");
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PASSWORD = "motdepasse-test";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const open = async (path, width = 390) => {
      const context = await b.newContext({ viewport: { width, height: 900 } });
      const p = await context.newPage();
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => {
        throw e;
      });
      p.on("dialog", (d) => d.accept());
      p.tap = (name) => p.getByRole("button", { name }).first().click();
      p.shot = (name) =>
        process.env.SHOTS &&
        p.screenshot({
          path: `${process.env.SHOTS}/${name}.png`,
          fullPage: true,
        });
      await p.goto(BASE + path, { waitUntil: "networkidle" });
      return p;
    };
    const login = async (phone, password) => {
      const p = await open("/pro");
      await p.getByLabel("Numéro de téléphone").fill(phone);
      await p.getByLabel("Mot de passe", { exact: true }).fill(password);
      await p.tap("Se connecter");
      await p.getByText("Se déconnecter").waitFor();
      return p;
    };
    const closed = await open("/");
    await closed.getByText(/restaurants sont fermés/).waitFor();
    const admin = await open("/admin#installation=test", 1280);
    await admin.getByLabel("Numéro de téléphone").fill("70000000");
    await admin.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await admin.tap("Créer l’administrateur");
    await admin.tap("Équipe");
    const access = async (phone, role, restaurant) => {
      await admin.getByLabel("Téléphone").fill(phone);
      await admin.getByLabel("Rôle").selectOption({ label: role });
      if (restaurant)
        await admin
          .getByLabel("Restaurant", { exact: true })
          .selectOption({ label: restaurant });
      await admin.tap("Créer l’accès");
      const notice = admin.getByRole("status").filter({ hasText: phone });
      return notice.locator("code").textContent();
    };
    const cook = await access("70000001", "Restaurant", "Le Maquis"),
      rider = await access("70000002", "Livreur");
    await admin.shot("equipe");
    await admin.tap("Réglages");
    await admin.getByLabel("Téléphone de contact").fill("70 11 22 33");
    await admin.getByLabel("Frais de livraison (F CFA)").fill("700");
    await admin.tap("Enregistrer");
    await admin.getByText("Réglages enregistrés.").waitFor();
    await admin.tap("Carte");
    await admin.getByText(/^Le Maquis · Fermé/).click();
    await admin.getByText("Ajouter un plat").filter({ visible: true }).click();
    const form = admin
      .locator("form")
      .filter({ has: admin.getByLabel("Nom du plat") })
      .filter({ visible: true });
    await form.getByLabel("Nom du plat").fill("Brochettes de test");
    await form.getByLabel("Prix").fill("1500");
    await form.getByLabel("Description").fill("Trois brochettes.");
    await form.getByLabel("Photo").setInputFiles("public/2.webp");
    await form.getByText("Enregistrer").click();
    const added = admin
      .getByRole("article")
      .filter({ hasText: "Brochettes de test" });
    await added.waitFor();
    if (!(await added.locator("img").getAttribute("src")).startsWith("/api/"))
      throw Error("Photo non enregistrée");
    await admin.shot("carte");
    const kitchen = await login("70000001", cook);
    await kitchen.getByText("Fermé · Ouvrir aux commandes").click();
    await kitchen.getByText("Ouvert · Fermer").waitFor();
    for (const width of [1536, 390]) {
      const client = await open("/", width);
      if (await client.getByRole("button", { name: "Ajouter Riz" }).isEnabled())
        throw Error("Commande possible dans un restaurant fermé");
      await client.shot("accueil" + width);
      await client.tap(/^Voir les \d+ plats/);
      await client.getByRole("link", { name: /Le Maquis/ }).click();
      await client.getByRole("heading", { name: "La carte" }).waitFor();
      if (await client.getByText("Riz gras au poulet").count())
        throw Error("Plat d’un autre restaurant sur la page");
      await client.shot("restaurant" + width);
      await client.tap("Ajouter Brochettes");
      if (width < 900) await client.tap("Panier");
      await client.tap("Commander");
      await client.getByLabel("Votre nom").fill("Client Test");
      await client.getByLabel("Téléphone").fill("70 00 00 09");
      await client.getByLabel("Quartier").selectOption("Koulouba");
      await client.getByLabel("Point de repère").fill("Portail bleu");
      await client.shot("adresse" + width);
      await client.tap("Valider l’adresse");
      await client.getByRole("dialog").getByText("Commander").click();
      await client.getByRole("dialog").getByText("2 300 F CFA").waitFor();
      await client.tap("Valider la commande");
      const title = await client
        .getByText(/Commande reçue · #/)
        .first()
        .textContent();
      const id = title.match(/#\w+/)[0];
      const card = (p) => p.getByRole("article").filter({ hasText: id });
      await card(kitchen).getByText("+22670000009").waitFor();
      if (await card(kitchen).getByText("Portail bleu").count())
        throw Error("Repère visible en cuisine");
      await kitchen.shot("cuisine");
      await card(kitchen).getByText("Accepter").click();
      await card(kitchen).getByText("Marquer prête").click();
      const courier = await login("70000002", rider);
      await card(courier).waitFor();
      if (await card(courier).getByText("+22670000009").count())
        throw Error("Téléphone visible avant la prise en charge");
      await card(courier).getByText("Récupérer la commande").click();
      await card(courier).getByText("Portail bleu").waitFor();
      await courier.shot("livreur");
      await card(courier).getByText("Marquer livrée").click();
      await client.getByText("Livrée · " + id).waitFor();
      console.log(width, "ok");
    }
    await admin.tap("Commandes");
    await admin.getByText(/Livrées aujourd’hui : 2/).waitFor();
    await admin.shot("commandes");
    const infos = await open("/infos", 1280);
    await infos.getByRole("link", { name: "+22670112233" }).waitFor();
    await infos.shot("infos");
  } finally {
    await b.close();
  }
})();
