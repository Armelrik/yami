# Yami

Commande et livraison de repas à Ouagadougou. Next.js, Node.js 24 et npm.

- Installer avec `npm ci`, puis démarrer avec `npm run dev`.
- Vérifier avec `npm test` et `npm run build`.
- Parcours complet dans Chromium, sur une base neuve : `SETUP_TOKEN=test YAMI_DB=/tmp/yami.db npm start`, puis `node tests/smoke.cjs` (variables CHROMIUM et BASE_URL facultatives).

## Mise en service

1. Définir SETUP_TOKEN (longue valeur aléatoire) côté serveur, puis ouvrir `/admin#installation=<jeton>` pour créer le premier administrateur. Le lien cesse de fonctionner dès qu’un administrateur existe.
2. Dans /admin : corriger les restaurants, les plats, les prix et les photos, régler les frais, les quartiers et les coordonnées du footer, puis créer les accès de l’équipe.
3. Ouvrir un restaurant depuis /admin ou /pro. Tous sont fermés au départ et un restaurant fermé ne reçoit aucune commande. Des horaires quotidiens facultatifs, modifiables aux mêmes endroits, coupent les commandes en dehors de la plage choisie ; fermer à la main reste prioritaire.

Mot de passe administrateur perdu : `npm run staff -- 70000000 admin` en affiche un nouveau (sur Neon si DATABASE_URL est définie, sinon SQLite).

## Fonctionnement

Le client commande sans compte, avec nom, téléphone et repère ; le paiement se fait en espèces. Son téléphone n’est pas vérifié : le restaurant l’appelle en cas de doute. Ses commandes sont liées à un cookie de 30 jours.

Le cycle de vie est décrit dans lib/flow.ts : reçue, en préparation, prête, en livraison, livrée. Le client annule et le restaurant refuse tant que la commande n’est pas acceptée ; l’administrateur peut annuler toute commande en cours. La clé (order_id, step) empêche deux transitions concurrentes, et une commande n’a qu’un livreur.

Les droits sont dans lib/access.ts. La cuisine voit le nom, le téléphone et le quartier ; le livreur obtient les coordonnées complètes en prenant la course ; l’administrateur voit tout.

La connexion des clients par SMS est prête mais masquée : ajouter l’appel du fournisseur dans lib/sms.ts. En local, le code s’affiche avec `npm run dev`.

Codes promo (lib/promos.ts) : créés dans /admin, une utilisation par numéro et une limite globale facultative, réservés à la confirmation et rendus si la commande est refusée ou annulée. Le numéro n’étant pas vérifié, seule la limite globale plafonne vraiment le coût d’une offre.

Avis (lib/reviews.ts) : une note par commande livrée, publiée sans nom. L’administrateur peut masquer un commentaire, pas retirer la note.

Comptes (lib/reports.ts) : l’administrateur voit par période les espèces encaissées par livreur et le montant à verser à chaque restaurant (prix des plats moins la commission ; Yami prend les réductions à sa charge), à la date de livraison (heure de Ouagadougou, UTC).

Commissions (lib/commissions.ts) : un taux général et, au besoin, un taux par restaurant, réglés dans /admin. Le montant est figé dans orders.commission à la commande ; les commandes antérieures à cette colonne comptent pour zéro. Les taux ne sont envoyés qu’à l’administrateur ; chaque restaurant voit le sien, avec ses ventes et ses versements, dans « Mes chiffres » (lib/earnings.ts). Chaque livreur y voit ses courses et les espèces à remettre (lib/rounds.ts).

Rémunération des livreurs (lib/pay.ts) : un montant fixe par course, 500 F CFA au départ, réglé sous les commissions dans /admin. Il est figé dans deliveries.pay à la prise en charge ; le livreur le garde sur ses espèces et remet le reste. Les courses antérieures à cette colonne comptent pour zéro.

Notifications (lib/push.ts) : le personnel les active par appareil dans /pro ou /admin (Web Push, sans prestataire). Nouvelle commande : le restaurant et l’administrateur ; commande prête : les livreurs ; refus ou annulation : les personnes concernées. Les messages ne contiennent aucune coordonnée du client. Les clés d’envoi sont créées au premier usage (settings, ligne 3) ; les effacer oblige chacun à réactiver. Un client peut suivre sa commande de la même façon depuis « Mes commandes » (table client_devices). Sur iPhone, Yami doit d’abord être ajouté à l’écran d’accueil.

Soldes (lib/settlements.ts) : l’administrateur enregistre les remises d’espèces des livreurs et les versements aux restaurants. Le solde couvre toutes les commandes livrées ; un montant supérieur au solde est refusé et une erreur s’annule sans s’effacer.

Carte des restaurants (lib/requests.ts) : dans /pro, un restaurant propose ses plats et ses modifications ; rien n’est publié avant la validation dans /admin, et un refus porte un motif. La disponibilité et les horaires restent immédiats. Chaque nouvel envoi change d’identifiant : l’administrateur valide exactement la version affichée.

## Données

Sans DATABASE_URL, le serveur utilise SQLite dans .data. Les photos sont réduites par le navigateur et stockées en base. Les coordonnées sont effacées 90 jours après la commande et les devis abandonnés après un jour ; ce nettoyage s’exécute à chaque commande confirmée.

## Application Android

Le dossier android/ contient une Trusted Web Activity : l’application (bf.yami.app) affiche le site en plein écran et suit ses mises à jour. Compilation avec le SDK Android 36 et Java 21 : `cd android && gradle :app:assembleRelease :app:bundleRelease`. La clé d’envoi reste hors du dépôt : `android/signature.properties` (ou le fichier désigné par YAMI_SIGNING) contient storeFile, storePassword et keyAlias. Augmenter versionCode à chaque envoi. Avant de livrer un APK, lancer `gradle :app:testDebugUnitTest`, qui ouvre l’application sous Android 7 à 15 et dessine l’écran de lancement image par image dans `android/app/build/`.

public/.well-known/assetlinks.json doit lister l’empreinte SHA-256 de la clé d’envoi et celle de la signature Google Play ; sinon une barre d’adresse apparaît dans l’application. Changer de domaine demande une nouvelle version (app/build.gradle et res/xml/shortcuts.xml).

## Déploiement Vercel

La production suit main. DATABASE_URL (chaîne Neon) et SETUP_TOKEN sont définies côté serveur, jamais avec le préfixe NEXT_PUBLIC_. `npm run vercel-build` initialise et vérifie le schéma avant compilation. Les prévisualisations ont besoin de leur propre branche Neon.
