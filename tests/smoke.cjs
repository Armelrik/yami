const { chromium } = require("playwright-core");
const BASE = process.env.BASE_URL || "http://localhost:3000";
(async () => {
  let b = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    for (let width of [1536, 390]) {
      let p = await b.newPage({ viewport: { width, height: 1024 } });
      p.setDefaultTimeout(10000);
      p.on("pageerror", console.log);
      await p.goto(BASE, { waitUntil: "networkidle" });
      const click = (name) => p.getByRole("button", { name }).first().click();
      await click("Ajouter Poulet");
      await click("Remplacer");
      if (width < 900) await click("Panier");
      await click("Augmenter");
      await p
        .getByText("8 600 F CFA")
        .filter({ visible: true })
        .first()
        .waitFor();
      await click("Commander");
      await click("Confirmer la simulation");
      await p.getByText(/Commande reçue · #/).waitFor();
      await p.goto(BASE + "/pro");
      await click("Le Maquis");
      for (let step of ["Accepter", "Marquer prête"]) await click(step);
      await click("Livreur");
      for (let step of ["Récupérer", "Marquer livrée"]) await click(step);
      await p.getByText("Aucune commande à traiter.").waitFor();
      await p.goto(BASE);
      await click(/commandes$/i);
      await p.getByText(/Livrée · #/).waitFor();
      console.log(width, "ok");
    }
  } finally {
    await b.close();
  }
})();
