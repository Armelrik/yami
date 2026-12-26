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
      // Le client revient sans cesse sur son écran : le suivi est immédiat. Le
      // personnel garde l'actualisation normale, toutes les cinq secondes.
      if (path.startsWith("/restaurant") || path === "/")
        await p.addInitScript(() =>
          setInterval(
            () => document.dispatchEvent(new Event("visibilitychange")),
            1200,
          ),
        );
      p.on("pageerror", (e) => {
        throw e;
      });
      p.on("dialog", (d) => d.accept());
      p.tap = (name) => p.getByRole("button", { name }).first().click();
      p.go = async (section, tab) => {
        await p
          .getByRole("navigation", { name: "Administration" })
          .getByRole("link", { name: section })
          .click();
        if (tab) await p.getByRole("link", { name: tab, exact: true }).click();
      };
      p.shot = (name, fullPage = true) =>
        process.env.SHOTS &&
        p.screenshot({
          path: `${process.env.SHOTS}/${name}.png`,
          fullPage,
        });
      await p.goto(BASE + path, { waitUntil: "networkidle" });
      return p;
    };
    const login = async (phone, password) => {
      const p = await open("/pro");
      await p.getByLabel("Numéro de téléphone").fill(phone);
      await p.getByLabel("Mot de passe", { exact: true }).fill(password);
      await p.tap("Se connecter");
      await p.getByText("Commandes à traiter").waitFor();
      return p;
    };
    const fits = async (where, p = admin) => {
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Débordement sur mobile : " + where);
    };
    const fakePush = async (p) => {
      await p.context().grantPermissions(["notifications"], {
        origin: BASE,
      });
      await p.evaluate(() => {
        const code = (n) =>
          btoa(String.fromCharCode(...Array(n).fill(4)))
            .replaceAll("+", "-")
            .replaceAll("/", "_")
            .replaceAll("=", "");
        let current = null;
        PushManager.prototype.getSubscription = async () => current;
        PushManager.prototype.subscribe = async ({ applicationServerKey }) => {
          if (applicationServerKey.length !== 87) throw Error("Clé absente");
          const endpoint = "https://fcm.googleapis.com/fcm/send/essai";
          return (current = {
            endpoint,
            toJSON: () => ({
              endpoint,
              keys: { p256dh: code(65), auth: code(16) },
            }),
            unsubscribe: async () => !(current = null),
          });
        };
      });
    };
    // La route des rappels n'accepte que les messages de la file.
    const forged = await fetch(BASE + "/api/rappels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "attente", id: "x" }),
    });
    if (forged.ok) throw Error("Rappel accepté sans la file");
    const closed = await open("/");
    await fits("accueil", closed);
    await closed.getByText(/restaurants sont fermés/).waitFor();
    const admin = await open("/admin#installation=test", 1280);
    await admin.getByLabel("Numéro de téléphone").fill("70000000");
    await admin.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
    await admin.tap("Créer l’administrateur");
    await admin.getByText("Avant l’ouverture · 0 sur 6").waitFor();
    await admin.shot("ouverture");
    await admin.setViewportSize({ width: 390, height: 800 });
    await fits("ouverture");
    await admin.shot("ouverture390");
    await admin.setViewportSize({ width: 1280, height: 900 });
    // La démo s'ouvre et se ferme d'un bloc, avec une mention pour les clients.
    await admin.tap("Ouvrir la démo");
    await admin.getByRole("button", { name: "Fermer la démo" }).waitFor();
    const trial = await open("/restaurant/4");
    await trial.getByText("Ouvert", { exact: true }).waitFor();
    await trial
      .getByText(/Restaurant d’exemple/)
      .first()
      .waitFor();
    await trial.shot("demo", false);
    // À la une : deux plats choisis, réordonnés, en tête de l'accueil.
    await admin.go("Promos", "À la une");
    for (const [find, dish] of [
      ["karite", "Pizza margherita"],
      ["maquis", "Poulet bicyclette"],
    ]) {
      await admin.getByLabel("Rechercher un plat").fill(find);
      await admin.tap("Mettre à la une " + dish);
      await admin.getByRole("button", { name: "Retirer " + dish }).waitFor();
    }
    await admin.tap("Monter Poulet bicyclette");
    await admin.getByRole("button", { name: "Monter Pizza" }).waitFor();
    await admin.setViewportSize({ width: 390, height: 800 });
    await fits("à la une");
    await admin.shot("une", false);
    await admin.setViewportSize({ width: 1280, height: 900 });
    const front = await open("/");
    await front.getByRole("heading", { name: "À la une" }).waitFor();
    const first = await front.locator("#plats article strong").allInnerTexts();
    if (
      first.slice(0, 2).join() !== "Poulet bicyclette,Pizza margherita" ||
      first.lastIndexOf("Poulet bicyclette") > 0
    )
      throw Error("Plats à la une incorrects : " + first.join());
    await fits("accueil à la une", front);
    await front.shot("accueil-une", false);
    await admin.go("Commandes");
    const pizza = await open("/restaurant/7");
    // Aperçu du lien dans WhatsApp : un JPEG léger, et le partage du téléphone.
    const preview = await pizza
      .locator('meta[property="og:image"]')
      .getAttribute("content");
    const picture = await pizza.request.get(
      BASE + preview.replace(/^https?:\/\/[^/]+/, ""),
    );
    if (
      picture.headers()["content-type"] !== "image/jpeg" ||
      (await picture.body()).length > 300000
    )
      throw Error("Aperçu de partage incorrect");
    await pizza.evaluate(() => {
      navigator.share = async (data) => {
        window.shared = data;
      };
    });
    await pizza.tap("Partager");
    const shared = await pizza.evaluate(() => window.shared);
    if (shared?.url !== BASE + "/restaurant/7")
      throw Error("Lien partagé incorrect");
    await fits("partage", pizza);
    await pizza.shot("partage", false);
    const poster = await open("/affiche/7");
    await poster.getByRole("img", { name: "QR code" }).waitFor();
    await fits("affichette", poster);
    await poster.tap("Quatre petites");
    if ((await poster.locator(".poster").count()) !== 4)
      throw Error("Planche d'affichettes incomplète");
    await pizza.tap("Ajouter Pizza margherita");
    const choose = pizza.getByRole("dialog");
    await choose.getByText("Ajouter · 3 500 F CFA").waitFor();
    await choose.getByLabel("Grande").check();
    await choose.getByLabel("Olives").check();
    await pizza.shot("options", false);
    await choose.getByText("Ajouter · 5 300 F CFA").click();
    await pizza.tap("Panier");
    await choose.getByText("Pizza margherita · Grande, Olives").waitFor();
    await choose.getByRole("button", { name: "Augmenter" }).click();
    await choose.getByText("10 600 F CFA").first().waitFor();
    await pizza.reload({ waitUntil: "networkidle" });
    await pizza.tap("Panier (2)");
    await choose.getByText("Pizza margherita · Grande, Olives").waitFor();
    // Le serveur refuse un choix obligatoire absent ou inventé.
    const outside = await pizza.evaluate(() =>
      fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cart: { 1: 1 },
          customer: "Test",
          phone: "70000007",
          address: "Ailleurs · Portail",
        }),
      }).then(async (x) => (await x.json()).error),
    );
    if (!/ne livrons plus ce quartier/.test(outside))
      throw Error("Quartier non livré accepté");
    for (const key of ["30", "30|Taille=Offerte"]) {
      const status = await pizza.evaluate(
        (k) =>
          fetch("/api/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cart: { [k]: 1 },
              customer: "Test",
              phone: "70000007",
              address: "Koulouba · Portail",
            }),
          }).then((x) => x.status),
        key,
      );
      if (status !== 409) throw Error("Choix accepté à tort : " + key);
    }
    await admin.tap("Fermer la démo");
    await admin.getByRole("button", { name: "Ouvrir la démo" }).waitFor();
    await admin.getByRole("link", { name: /Indiquer un contact/ }).click();
    await admin.getByLabel("Téléphone de contact").waitFor();
    await admin.go("Réglages", "Équipe");
    const access = async (phone, role, restaurant) => {
      await admin.getByLabel("Téléphone").fill(phone);
      await admin.getByLabel("Rôle").selectOption({ label: role });
      if (restaurant)
        await admin
          .getByLabel("Restaurant", { exact: true })
          .selectOption({ label: restaurant });
      else await admin.getByLabel("Prénom", { exact: true }).fill("Moussa");
      await admin.tap("Créer l’accès");
      const notice = admin.getByRole("status").filter({ hasText: phone });
      return notice.locator("code").textContent();
    };
    const cook = await access("70000001", "Restaurant", "Le Maquis"),
      rider = await access("70000002", "Livreur");
    await admin.shot("equipe");
    await admin.go("Finances", "Commissions");
    await admin.getByLabel("Taux général").fill("10");
    await admin.tap("Enregistrer le taux général");
    await admin.getByText("Taux général : 10 %.").waitFor();
    const pick = admin.getByLabel("Restaurant", { exact: true }),
      find = admin.getByLabel("Rechercher un restaurant");
    await find.fill("introuvable");
    await admin.getByText("Aucun restaurant trouvé.").waitFor();
    await find.fill("fraiche");
    if ((await pick.locator("option").allTextContents()).length !== 1)
      throw Error("Recherche de restaurant non filtrée");
    await find.fill("");
    await pick.selectOption({ label: "Le Maquis · taux général" });
    await admin.getByLabel("Taux du restaurant").fill("12.5");
    await admin.tap("Enregistrer ce taux");
    await admin.getByText("Le Maquis : 12,5 %.").waitFor();
    if ((await admin.getByLabel("Montant par course").inputValue()) !== "500")
      throw Error("Montant par course attendu : 500 F");
    await admin.getByLabel("Montant par course").fill("600");
    await admin.tap("Enregistrer le montant");
    await admin.getByText("600 F CFA par course.").waitFor();
    await admin.getByLabel("Montant par course").fill("500");
    await admin.tap("Enregistrer le montant");
    await admin.getByText("500 F CFA par course.").waitFor();
    await admin.shot("commissions");
    await admin.go("Promos");
    await admin.getByLabel("Code", { exact: true }).fill("test20");
    await admin.getByLabel("Valeur").fill("20");
    await admin.getByLabel("Minimum").fill("1000");
    await admin.tap("Créer le code");
    await admin.getByText("0 utilisation").waitFor();
    await admin.shot("promos");
    await admin.go("Réglages", "Contact");
    await admin.getByLabel("Téléphone de contact").fill("70 11 22 33");
    await admin.tap("Enregistrer");
    await admin.getByText("Réglages enregistrés.").waitFor();
    await admin.go("Réglages", "Livraison");
    await admin.getByLabel("Frais de livraison (F CFA)").fill("600");
    await admin.tap("Enregistrer");
    await admin.getByText("Réglages enregistrés.").waitFor();
    await admin.shot("livraison");
    // Koulouba a son prix, 700 F ; les autres suivent les 600 F généraux.
    await admin.go("Réglages", "Quartiers");
    const zone = (name) =>
      admin.getByRole("article").filter({
        has: admin.getByText(name, { exact: true }),
      });
    await zone("Koulouba").getByText("Modifier").click();
    await admin.getByLabel("Prix pour le client · Koulouba").fill("700");
    await zone("Koulouba").getByText("Enregistrer").click();
    await zone("Koulouba").getByText("700 F CFA").waitFor();
    await admin.getByText("Ajouter un quartier", { exact: true }).click();
    for (const name of ["Karpala", "karpala"]) {
      await admin.getByLabel("Nom du quartier").fill(name);
      await admin.getByLabel("Prix pour le client · nouveau").fill("1500");
      await admin.getByLabel("Paie du livreur · nouveau").fill("1000");
      await admin.tap("Ajouter le quartier");
      await zone("Karpala").getByText("1 500 F CFA").waitFor();
      await zone("Karpala").getByText("Livreur : 1 000 F CFA").waitFor();
    }
    await admin.getByText("Ce quartier est déjà dans la liste.").waitFor();
    const size0 = admin.viewportSize();
    await admin.shot("quartiers");
    await admin.setViewportSize({ width: 390, height: 844 });
    await fits("quartiers");
    await admin.shot("quartiers390");
    await admin.setViewportSize(size0);
    await zone("Dassasgho").getByText("Modifier").click();
    await zone("Dassasgho").getByText("Retirer ce quartier").click();
    await zone("Dassasgho").waitFor({ state: "detached" });
    await admin.go("Restaurants");
    await admin.getByRole("link", { name: /^Le Maquis/ }).click();
    await admin.tap("Ajouter un plat");
    const form = admin
      .locator("form")
      .filter({ has: admin.getByLabel("Nom du plat") })
      .filter({ visible: true });
    await form.getByLabel("Nom du plat").fill("Brochettes de test");
    await form.getByLabel("Prix").fill("1500");
    await form.getByLabel("Description").fill("Trois brochettes.");
    await form.getByText("Ajouter une taille ou un supplément").click();
    await form.getByLabel("Titre du choix 1").fill("Préférences");
    await form.getByLabel("Type du choix 1").selectOption("many");
    await form.getByLabel("Choix 1, proposition 1").fill("Sans oignons");
    await form.getByLabel("Photo").setInputFiles("public/2.webp");
    await form.getByText("Enregistrer").click();
    const added = admin
      .getByRole("article")
      .filter({ hasText: "Brochettes de test" });
    await added.waitFor();
    if (!(await added.locator("img").getAttribute("src")).startsWith("/api/"))
      throw Error("Photo non enregistrée");
    await admin.shot("carte");
    await admin.getByRole("link", { name: "Fiche" }).click();
    await admin.getByLabel("Quartier du restaurant").fill("Koulouba");
    await admin.tap("Enregistrer");
    await admin.getByText("Fiche enregistrée.").waitFor();
    await admin.shot("fiche");
    // L'adresse garde la position après un rechargement.
    await admin.reload({ waitUntil: "networkidle" });
    if (
      (await admin.getByLabel("Quartier du restaurant").inputValue()) !==
      "Koulouba"
    )
      throw Error("Fiche non conservée");
    const kitchen = await login("70000001", cook);
    // Notifications : abonnement simulé, puis vraie réception par sw.js.
    await fakePush(kitchen);
    await kitchen.tap("Activer les notifications");
    await kitchen.getByText("Notifications activées").waitFor();
    await kitchen.shot("notifications");
    const cdp = await kitchen.context().newCDPSession(kitchen);
    const worker = new Promise((done) =>
      cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => {
        if (e.registrations[0]) done(e.registrations[0].registrationId);
      }),
    );
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: BASE,
      registrationId: await worker,
      data: JSON.stringify({
        title: "Nouvelle commande",
        body: "Le Maquis",
        tag: "essai",
        url: "/pro",
      }),
    });
    await kitchen.waitForFunction(async () => {
      const r = await navigator.serviceWorker.ready;
      const [n] = await r.getNotifications();
      return n?.title === "Nouvelle commande" && n.data === "/pro";
    });
    await kitchen.tap("Désactiver");
    await kitchen.getByText("Activer les notifications").waitFor();
    // Le restaurant propose un plat : rien n'est public avant la validation.
    const propose = (body) =>
      kitchen.evaluate(
        (b) =>
          fetch("/api/manage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(b),
          }).then((r) => r.status),
        body,
      );
    const plate = { action: "dish", name: "X", price: 1, category: 1 };
    if ((await propose({ ...plate, id: "0" })) !== 403)
      throw Error("Plat d’un autre restaurant modifiable");
    for (const body of [
      { action: "decide", id: "x", value: true },
      { action: "restaurant", name: "X" },
      { action: "archive", kind: "dish", id: "1" },
    ])
      if ((await propose(body)) !== 403)
        throw Error("Action réservée à l’administrateur : " + body.action);
    await kitchen.getByRole("link", { name: "Ma carte" }).click();
    await kitchen.tap("Ajouter un plat");
    await kitchen.getByLabel("Nom du plat").fill("Soupe de test");
    await kitchen.getByLabel("Prix").fill("1200");
    await kitchen.tap("Ajouter une taille ou un supplément");
    await kitchen.getByLabel("Titre du choix 1").fill("Accompagnement");
    await kitchen.getByLabel("Choix 1, proposition 1").fill("Pain");
    await kitchen.tap("Ajouter une proposition");
    await kitchen.getByLabel("Choix 1, proposition 2").fill("Riz");
    await kitchen.getByLabel("Choix 1, supplément 2 en F CFA").fill("300");
    await fits("choix d’un plat", kitchen);
    await kitchen.shot("choix");
    await kitchen.getByLabel("Photo").setInputFiles("public/2.webp");
    await kitchen.tap("Enregistrer");
    await kitchen.getByText("En attente", { exact: true }).waitFor();
    await kitchen.tap("Modifier Poulet bicyclette");
    await kitchen.getByLabel("Prix").fill("4500");
    await kitchen.tap("Enregistrer");
    await kitchen.getByText("Demande en cours").waitFor();
    await fits("carte du restaurant", kitchen);
    await kitchen.shot("macarte");
    const visitor = await open("/restaurant/1");
    const stranger = await visitor.evaluate(() =>
      fetch("/api/suivi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).then((r) => r.status),
    );
    if (stranger !== 403) throw Error("Suivi ouvert sans commande");
    if (await visitor.getByText("Soupe de test").count())
      throw Error("Plat publié sans validation");
    await visitor.getByText("4 000 F CFA").waitFor();
    await admin.go("Restaurants", "Avis");
    await admin.getByRole("link", { name: "À valider (2)" }).click();
    await admin.getByText("→ 4 500 F CFA").waitFor();
    await admin
      .getByText("Accompagnement (un choix) : Pain, Riz +300 F CFA")
      .waitFor();
    await admin.shot("valider");
    await admin.tap("Valider Soupe de test");
    await admin.getByRole("link", { name: "À valider (1)" }).waitFor();
    await admin.getByText("Refuser", { exact: true }).click();
    await admin.getByLabel("Motif").fill("Prix à revoir");
    await admin.tap("Refuser ce plat");
    await admin.getByText("Aucune demande en attente.").waitFor();
    await visitor.reload({ waitUntil: "networkidle" });
    await visitor.getByText("Soupe de test").first().waitFor();
    await visitor.getByText("4 000 F CFA").waitFor();
    await kitchen.reload({ waitUntil: "networkidle" });
    await kitchen.getByText("Motif : Prix à revoir").waitFor();
    await kitchen.shot("refus");
    await kitchen.tap("Supprimer");
    await kitchen.getByText("Demandes envoyées").waitFor({ state: "detached" });
    await kitchen.getByText("Fermé · Ouvrir aux commandes").click();
    await kitchen.getByText("Ouvert · Fermer").waitFor();
    // Une plage qui s'ouvre dans deux heures coupe les commandes, puis on la retire.
    const start = Date.now();
    const at = (h) => new Date(start + h * 3600000).toISOString().slice(11, 16);
    await kitchen.getByRole("link", { name: "Horaires" }).click();
    await kitchen.getByLabel("Ouvre à").fill(at(2));
    await kitchen.getByLabel("Ferme à").fill(at(4));
    await kitchen.tap("Enregistrer les horaires");
    await kitchen.getByText("Horaires enregistrés.").waitFor();
    await kitchen.shot("horaires");
    const early = await open("/restaurant/1");
    await early.getByText("Ouvre à " + at(2), { exact: true }).waitFor();
    // Avant l'ouverture, seule une livraison plus tard dans la journée est
    // proposée ; en fin de soirée, plus rien.
    const day = (h) => new Date(Date.now() + h * 3600000).getUTCDate();
    const later = day(0) === day(3.6);
    if (
      (await early
        .getByRole("button", { name: "Ajouter Poulet" })
        .isEnabled()) !== later
    )
      throw Error("Commande hors horaires incorrecte");
    if (later) {
      await early.tap("Ajouter Poulet");
      await early.tap(/^Ajouter · /);
      await early.tap("Panier");
      await early.getByRole("dialog").getByText("Où livrer ?").click();
      await early.getByLabel("Votre nom").fill("Client Midi");
      await early.getByLabel("Téléphone").fill("70 00 00 07");
      await early.getByLabel("Quartier").selectOption("Koulouba");
      await early.getByLabel("Point de repère").fill("Bureau");
      await early.tap("Valider l’adresse");
      const box = early.getByRole("dialog"),
        when = box.getByLabel("Heure de livraison");
      if (await when.getByText("dès que possible").count())
        throw Error("Livraison immédiate proposée avant l’ouverture");
      await early.shot("plus-tard", false);
      await box.getByText("Commander", { exact: true }).click();
      await box.getByText(/^Livraison aujourd’hui vers \d\d:\d\d$/).waitFor();
      await early.tap("Valider la commande");
      await box.getByText(/^Livraison vers \d\d:\d\d$/).waitFor();
      await fits("plus tard", early);
      await kitchen.getByRole("link", { name: "Commandes" }).click();
      await kitchen.getByRole("button", { name: /^Accepter pour/ }).waitFor();
      if (await kitchen.getByLabel(/^Accepter, prête dans/).count())
        throw Error("Délai proposé pour une commande planifiée");
      await kitchen.shot("planifiee");
      await kitchen.tap(/^Accepter pour/);
      await kitchen.getByText(/à commencer vers \d\d:\d\d/).waitFor();
      await kitchen.shot("planifiee-acceptee");
      await box.getByText(/^Acceptée · #/).waitFor();
      await early.shot("suivi-plus-tard", false);
      const status = await admin.evaluate(async () => {
        const list = await fetch("/api/orders?vue=pro").then((r) => r.json());
        const id = list.find((o) => o.customer === "Client Midi").id;
        const r = await fetch("/api/orders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: "annulee" }),
        });
        return r.status;
      });
      if (status !== 200) throw Error("Annulation d’une commande planifiée");
      await kitchen.getByRole("link", { name: "Horaires" }).click();
    } else console.log("trop tard pour tester la commande planifiée");
    const refused = await early.evaluate(() =>
      fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cart: { 1: 1 },
          customer: "Test",
          phone: "70000008",
          address: "Koulouba · Portail",
        }),
      }).then((r) => r.status),
    );
    if (refused !== 409) throw Error("Serveur : commande hors horaires");
    await kitchen.tap("Sans horaires");
    await kitchen.getByText("Horaires supprimés.").waitFor();
    await kitchen.getByRole("link", { name: "Commandes" }).click();
    await admin.goto(BASE + "/admin#promos/fidelite");
    await admin.getByText("Arrêtée : les clients ne voient rien.").waitFor();
    await admin.getByLabel("Nombre de commandes livrées").fill("1");
    await admin.tap("Activer la fidélité");
    await admin.getByText(/^Active : Livraison offerte après 1/).waitFor();
    await admin.shot("fidelite");
    const minimum = async (value) => {
      await admin.go("Réglages", "Livraison");
      await admin.getByLabel("Minimum de plats").fill(value);
      await admin.tap("Enregistrer");
      await admin.getByText("Réglages enregistrés.").waitFor();
    };
    await minimum("2000");
    const small = await open("/restaurant/1", 390);
    await small.tap("Ajouter Brochettes");
    await small.tap(/^Ajouter · 1 500/);
    await small.tap("Panier");
    const bag = small.getByRole("dialog");
    if (await bag.getByRole("button", { name: "Encore 500 F" }).isEnabled())
      throw Error("Commande possible sous le minimum");
    await bag.getByText(/^Minimum de commande/).scrollIntoViewIfNeeded();
    await small.shot("minimum", false);
    const low = await small.evaluate(() =>
      fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cart: JSON.parse(localStorage.yami).cart,
          customer: "Test",
          phone: "70000006",
          address: "Koulouba · Portail",
        }),
      }).then(async (r) => r.status + (await r.json()).error),
    );
    if (!/^409Le minimum de commande est de 2.000/.test(low))
      throw Error("Serveur : minimum ignoré, " + low);
    await bag.getByLabel("Augmenter").click();
    await bag.getByText("Commander", { exact: true }).waitFor();
    // Juste au minimum, la commande passe : la suite commande 1 500 F.
    await minimum("1500");
    for (const width of [1536, 390]) {
      const client = await open("/", width);
      // Accueil : trois catégories de trois plats au plus.
      if ((await client.locator("#plats article").count()) > 9)
        throw Error("Trop de plats à l’accueil");
      if ((await client.locator("#plats h2").count()) !== 3)
        throw Error("Trois catégories attendues à l’accueil");
      await client.shot("accueil" + width);
      await client.tap(/^Riz$/);
      await client.getByRole("heading", { name: "Riz" }).waitFor();
      if (
        await client
          .getByRole("button", { name: "Ajouter Riz" })
          .first()
          .isEnabled()
      )
        throw Error("Commande possible dans un restaurant fermé");
      await client.shot("categorie" + width);
      await client.getByRole("link", { name: /Le Maquis/ }).click();
      await client.getByRole("heading", { name: "Grillades" }).waitFor();
      if (await client.getByText("Riz gras au poulet").count())
        throw Error("Plat d’un autre restaurant sur la page");
      await client.shot("restaurant" + width);
      await client.tap("Ajouter Brochettes");
      await client.getByLabel("Sans oignons").check();
      await client.tap(/^Ajouter · 1 500/);
      if (width < 900) await client.tap("Panier");
      await client
        .getByText("Livraison de 600 F CFA à 1 500 F CFA selon le quartier.")
        .filter({ visible: true })
        .first()
        .waitFor();
      await client.tap("Commander");
      await client.getByLabel("Votre nom").fill("Client Test");
      await client.getByLabel("Téléphone").fill("70 00 00 09");
      await client.getByLabel("Quartier").selectOption("Koulouba");
      await client.getByLabel("Point de repère").fill("Portail bleu");
      await client.shot("adresse" + width);
      await client.tap("Valider l’adresse");
      // Le code vaut une fois par numéro : le second passage est refusé.
      const basket = client.getByRole("dialog"),
        first = width === 1536;
      await basket.getByLabel("Précision").fill("Sans piment");
      await basket.getByLabel("Code promo").fill("test20");
      await client.shot("panier" + width, false);
      await basket.getByText("Commander").click();
      if (!first) {
        await basket.getByText(/déjà été utilisé/).waitFor();
        await basket.getByLabel("Code promo").fill("");
        await basket.getByText("Commander").click();
      }
      await basket.getByText(first ? "2 000 F CFA" : "2 300 F CFA").waitFor();
      await basket.getByText("Précision : Sans piment").waitFor();
      await basket.getByText(/commandes sont des essais/).waitFor();
      await client.shot("confirmation" + width, false);
      await client.tap("Valider la commande");
      const title = await client
        .getByText(/Commande reçue · #/)
        .first()
        .textContent();
      const id = title.match(/#\w+/)[0];
      if (first) {
        await fakePush(client);
        const follow = client.getByRole("switch", { name: /Me prévenir/ });
        await follow.click();
        await client
          .getByRole("switch", { name: "Notifications activées" })
          .waitFor();
        await client.shot("suivi", false);
        await client.getByRole("switch").click();
        await follow.waitFor();
        await client.goto(BASE + "/#commandes", { waitUntil: "networkidle" });
        await client.getByText(/Commande reçue · #/).waitFor();
      }
      const card = (p) => p.getByRole("article").filter({ hasText: id });
      await card(kitchen).getByText("+22670000009").waitFor();
      if (await card(kitchen).getByText("Portail bleu").count())
        throw Error("Repère visible en cuisine");
      await card(kitchen)
        .getByText("Brochettes de test · Sans oignons")
        .waitFor();
      await card(kitchen).getByText("Précision : Sans piment").waitFor();
      await card(kitchen)
        .getByText(/Commande d’essai/)
        .waitFor();
      await kitchen.shot("cuisine");
      await fits("accepter", kitchen);
      await card(kitchen).getByLabel("Accepter, prête dans 30 minutes").click();
      await card(kitchen)
        .getByText(/À finir vers \d\d:\d\d/)
        .waitFor();
      await kitchen.shot("preparation");
      await client.getByText("En préparation · " + id).waitFor();
      await client.getByText(/^vers \d\d:\d\d$/).waitFor();
      const planned = client.getByText(/^vers \d\d:\d\d$/),
        before = await planned.textContent();
      const refused = await client.evaluate(
        async (short) => {
          const list = await fetch("/api/orders").then((r) => r.json());
          const o = list.find((x) => x.id.startsWith(short));
          const r = await fetch("/api/orders", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: o.id, later: o.events[0].ready }),
          });
          return r.status;
        },
        id.replace("#", ""),
      );
      if (refused !== 403) throw Error("Délai modifiable par le client");
      await card(kitchen).getByText("Ajouter 10 minutes").click();
      await client.waitForFunction(
        (old) =>
          [...document.querySelectorAll(".timeline time")].some(
            (t) => /^vers/.test(t.textContent) && t.textContent !== old,
          ),
        before,
      );
      await client.shot("delai" + width, false);
      await card(kitchen).getByText("Marquer prête").click();
      const courier = await login("70000002", rider);
      await card(courier).waitFor();
      if (await card(courier).getByText("+22670000009").count())
        throw Error("Téléphone visible avant la prise en charge");
      await card(courier).getByText("Votre gain : 500 F CFA").waitFor();
      if (await card(kitchen).getByText("Votre gain").count())
        throw Error("Gain du livreur visible par le restaurant");
      await courier.shot("gain" + width);
      await card(courier).getByText("Récupérer la commande").click();
      await card(courier).getByText("Portail bleu").waitFor();
      if (await card(courier).getByText("Sans piment").count())
        throw Error("Précision visible par le livreur");
      await courier.shot("livreur");
      await client.getByText("En livraison · " + id).waitFor();
      const call = client.locator(".rider").getByRole("link");
      if ((await call.getAttribute("href")) !== "tel:+22670000002")
        throw Error("Livreur non joignable par le client");
      await client.locator(".rider").getByText("Moussa").waitFor();
      await client.locator(".rider").scrollIntoViewIfNeeded();
      await fits("livreur", client);
      await client.shot("coursier" + width, false);
      await card(courier).getByText("Marquer livrée").click();
      await client.getByText("Livrée · " + id).waitFor();
      await client.tap(first ? "4 étoiles" : "5 étoiles");
      if (first) await client.getByLabel("Commentaire").fill("Très bon repas.");
      await client.shot("avis" + width, false);
      await client.tap("Publier mon avis");
      await client.getByText("Votre note").waitFor();
      await client.tap("Commander à nouveau");
      await client
        .getByRole("dialog")
        .getByText("Brochettes de test")
        .waitFor();
      // Une commande livrée : la suivante a sa livraison offerte.
      await basket.getByText(/^Fidélité : la livraison offerte/).waitFor();
      await client.shot("fidelite-panier" + width, false);
      await basket.getByText("Commander", { exact: true }).click();
      await basket.getByText(/^Merci de votre fidélité/).waitFor();
      await basket.getByText("1 600 F CFA").waitFor();
      await client.goto(BASE + "/#commandes", { waitUntil: "networkidle" });
      await client.getByText(/^Fidélité : vous avez/).waitFor();
      await fits("fidélité", client);
      await client.shot("fidelite" + width, false);
      console.log(width, "ok");
    }
    // Le livreur est là ; le reste concerne de vrais restaurants.
    await admin.go("Commandes", "En cours");
    await admin.getByText("Avant l’ouverture · 1 sur 6").waitFor();
    await admin.go("Commandes", "Historique");
    await admin.getByLabel("Rechercher une commande").fill("maquis");
    await admin
      .getByText(/^Livrée · #/)
      .first()
      .waitFor();
    await admin.shot("historique");
    await admin.go("Commandes", "Clients");
    await admin.getByLabel("Rechercher un client").fill("koulouba");
    await admin
      .getByText(/Dernière le/)
      .first()
      .waitFor();
    await admin
      .getByRole("link", { name: /^Appeler/ })
      .first()
      .waitFor();
    await fits("clients", admin);
    await admin.shot("clients");
    // Douze clients simulés : pages de dix, habitués et absents.
    const size = admin.viewportSize();
    await admin.setViewportSize({ width: 390, height: 844 });
    await admin.route("**/api/report?vue=clients", (r) =>
      r.fulfill({
        json: Array.from({ length: 12 }, (_, i) => ({
          phone: "+226700011" + (10 + i),
          name: "Client " + (i + 1),
          area: "Koulouba",
          delivered: i % 4,
          failed: i % 2,
          spent: 6900 * (i % 4),
          last: Date.now() - i * 4 * 86400000,
          shop: "Le Maquis",
        })),
      }),
    );
    await admin.go("Commandes", "Historique");
    await admin.go("Commandes", "Clients");
    await admin.getByText("Page 1 sur 2").waitFor();
    await fits("clients");
    await admin.shot("clients390");
    await admin.tap("Suivant");
    await admin.getByText("Client 12", { exact: true }).waitFor();
    await admin.tap("Habitués (3)");
    await admin.tap("Absents (4)");
    await admin.getByLabel("Rechercher un client").fill("70 00 11 20");
    await admin.getByText("Client 11", { exact: true }).waitFor();
    await admin.unroute("**/api/report?vue=clients");
    await admin.setViewportSize(size);
    for (const p of [kitchen, await open("/", 390)]) {
      const r = await p.request.get(BASE + "/api/report?vue=clients");
      if (r.status() !== 403) throw Error("Clients visibles hors admin");
    }
    await admin.go("Finances");
    await admin.getByText("Commandes livrées").waitFor();
    // 2 000 F avec le code, puis 2 300 F sans : un seul livreur les détient.
    await admin
      .getByRole("article")
      .filter({ hasText: "+22670000002" })
      .getByText("4 300 F CFA")
      .waitFor();
    await admin
      .getByRole("article")
      .filter({ hasText: "Le Maquis" })
      .getByText("2 624 F CFA", { exact: true })
      .waitFor();
    // Commission propre au Maquis : 12,5 % de 1 500 F, arrondi à 188 F, deux fois.
    // Moins 500 F par course pour le livreur.
    await admin.getByText("676 F CFA", { exact: true }).waitFor();
    await admin.shot("comptes");
    await admin.go("Finances", "Statistiques");
    await admin.getByText(/^Au plus fort/).waitFor();
    // Les deux commandes portent sur le même plat, une unité chacune.
    await admin
      .getByRole("article")
      .filter({ hasText: "Brochettes de test" })
      .getByText("2", { exact: true })
      .waitFor();
    await admin.getByText("Temps de préparation moyen").waitFor();
    await admin.shot("statistiques");
    await admin.go("Finances", "Soldes");
    const holder = admin
      .getByRole("article")
      .filter({ hasText: "Encaissé 4 300 F CFA" });
    await holder.getByText("Enregistrer une remise").click();
    await holder.getByLabel("Montant").fill("3000");
    await holder.getByRole("button", { name: "Enregistrer" }).click();
    await admin.getByText("remis 3 000 F CFA").waitFor();
    // Le restaurant voit ses ventes et sa commission, pas le reste des comptes.
    await kitchen.getByRole("link", { name: "Mes chiffres" }).click();
    await kitchen
      .getByText("−376 F CFA")
      .or(kitchen.getByText("-376 F CFA"))
      .waitFor();
    await kitchen.getByText("12,5 %").waitFor();
    await kitchen.getByText("2 624 F CFA").first().waitFor();
    await fits("chiffres du restaurant", kitchen);
    await kitchen.shot("chiffres");
    for (const view of ["", "stats"]) {
      const status = await kitchen.evaluate(
        (v) =>
          fetch(`/api/report?du=2026-01-01&au=2026-01-02&vue=${v}`).then(
            (r) => r.status,
          ),
        view,
      );
      if (status !== 403) throw Error("Comptes de Yami ouverts au restaurant");
    }
    // Le livreur voit ses courses et ce qu'il doit encore remettre.
    const rounds = await login("70000002", rider);
    const list = await rounds.request.get(BASE + "/api/report?vue=clients");
    if (list.status() !== 403) throw Error("Clients visibles par un livreur");
    await rounds.getByRole("link", { name: "Mes chiffres" }).click();
    await rounds.getByText("300 F CFA", { exact: true }).waitFor();
    await rounds.getByText("Courses livrées").waitFor();
    await rounds.getByText("1 000 F CFA").first().waitFor();
    if ((await rounds.getByRole("article").count()) !== 2)
      throw Error("Courses du livreur incomplètes");
    if (await rounds.getByText("+22670000009").count())
      throw Error("Client visible après la livraison");
    await rounds.getByText(/le détail/).click();
    await fits("chiffres du livreur", rounds);
    await rounds.shot("rounds");
    const denied = await rounds.evaluate(() =>
      fetch("/api/report?du=2026-01-01&au=2026-01-02&vue=restaurant").then(
        (r) => r.status,
      ),
    );
    if (denied !== 403) throw Error("Comptes ouverts au livreur");
    if (await holder.getByLabel("Montant").isVisible())
      throw Error("Formulaire de remise resté ouvert");
    await admin.getByText("300 F CFA", { exact: true }).first().waitFor();
    await admin.shot("soldes");
    await admin.tap("Annuler");
    await admin.getByText("remis 0 F CFA").waitFor();
    await admin.tap("Restaurants");
    await admin.getByText("Dû 2 624 F CFA").waitFor();
    const rated = await open("/restaurant/1");
    await rated.getByText("★ 4,5 (2 avis)").waitFor();
    await rated.getByText("Très bon repas.").waitFor();
    await rated.shot("note");
    await admin.reload({ waitUntil: "networkidle" });
    await admin.go("Restaurants", "Avis");
    await admin.tap("Masquer le commentaire");
    await admin.getByText("Masqué · Réafficher").waitFor();
    await admin.shot("avis");
    await rated.reload({ waitUntil: "networkidle" });
    if (await rated.getByText("Très bon repas.").count())
      throw Error("Commentaire masqué encore visible");
    // Carte : dix restaurants par page, recherche en haut.
    await admin.evaluate(async () => {
      for (const name of ["Essai A", "Essai B"])
        await fetch("/api/manage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "restaurant", name }),
        });
    });
    await admin.reload({ waitUntil: "networkidle" });
    await admin.go("Restaurants");
    await admin.getByLabel("Rechercher un restaurant").waitFor();
    const listed = admin.locator("a.card");
    const expect = async (n, what) => {
      if ((await listed.count()) !== n) throw Error("Carte : " + what);
    };
    await expect(10, "dix restaurants attendus");
    if (await admin.getByText(/^Page /).count())
      throw Error("Pagination inutile à dix restaurants");
    await admin.tap("Ajouter un restaurant");
    await admin.getByLabel("Nom du restaurant").fill("Essai C");
    await admin
      .locator("form")
      .filter({ has: admin.getByLabel("Nom du restaurant") })
      .getByText("Enregistrer")
      .click();
    await admin.getByText("Page 2 sur 2").waitFor();
    await expect(1, "le nouveau restaurant seul en page 2");
    await admin.tap("Précédent");
    await expect(10, "dix restaurants en page 1");
    await admin.shot("pages");
    await admin.setViewportSize({ width: 390, height: 900 });
    await fits("restaurants");
    await admin.shot("pages390");
    await admin.goto(BASE + "/admin#restaurants/liste/1", {
      waitUntil: "networkidle",
    });
    await fits("plats");
    await admin.shot("carte390");
    for (const place of [
      "commandes/encours",
      "commandes/historique",
      "restaurants/avis",
      "restaurants/valider",
      "restaurants/liste/6",
      "restaurants/liste/1/horaires",
      "restaurants/liste/1/fiche",
      "finances/comptes",
      "finances/soldes",
      "finances/statistiques",
      "finances/commissions",
      "promos/codes",
      "reglages/equipe",
      "reglages/compte",
    ]) {
      await admin.goto(BASE + "/admin#" + place);
      await admin.waitForTimeout(150);
      await fits(place);
      await admin.shot("m-" + place.replaceAll("/", "-"));
    }
    await admin.goto(BASE + "/admin#restaurants");
    await admin.getByText("Page 1 sur 2").waitFor();
    await admin.tap("Suivant");
    await admin.getByLabel("Rechercher un restaurant").fill("gounghin");
    await admin.getByRole("link", { name: /Le Coin Braisé/ }).waitFor();
    await expect(1, "recherche par quartier");
    // Les essais s'effacent d'un bloc, y compris leurs comptes et leurs avis.
    await admin.goto(BASE + "/admin#commandes/encours");
    await admin.reload({ waitUntil: "networkidle" });
    const erase = admin.getByRole("button", { name: /Effacer les commandes/ });
    await erase.scrollIntoViewIfNeeded();
    await fits("effacer");
    await admin.shot("effacer");
    await erase.click();
    await admin
      .getByText(`Commandes d’essai effacées : ${later ? 3 : 2}.`)
      .waitFor();
    if (await erase.count()) throw Error("Essais encore présents");
    await admin.goto(BASE + "/admin#finances/soldes");
    await admin.getByText("Soldes").first().waitFor();
    if (await admin.getByText("Encaissé").count())
      throw Error("Essais encore dans les soldes");
    const infos = await open("/infos", 1280);
    await infos.getByRole("link", { name: "+22670112233" }).waitFor();
    await infos.shot("infos");
  } finally {
    await b.close();
  }
})();
