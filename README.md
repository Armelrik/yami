# Yami

Site Next.js de démonstration pour Ouagadougou. Utiliser Node.js 24 et npm.

- Installer avec `npm ci`, puis démarrer avec `npm run dev`.
- Exécuter `npm test` et `npm run build`. Lancer la compilation avec `npm start`.
- Sur une instance locale de test au port 3000, exécuter `node tests/smoke.cjs` avec Chromium installé (chemin configurable via CHROMIUM). Ce parcours crée deux commandes de démonstration et les mène jusqu’à la livraison.

## Données

Sans DATABASE_URL, le serveur initialise SQLite dans .data. Pour Neon, exécuter schema.sql sur une branche de développement puis renseigner DATABASE_URL dans .env.local côté serveur et redémarrer. Les deux bases sont indépendantes. Les commandes et les devis contiennent le repère fourni, éventuellement des coordonnées GPS. Utiliser des données fictives et prévoir une politique de purge avant tout test public.

## Périmètre

Le catalogue et le barème fixe de la maquette résident dans lib/core.ts. Le premier panier contient un riz gras. Les avantages peuvent être composés via Benefit. Les commandes de simulation sont isolées par cookie de navigateur. Les droits dans lib/access.ts préparent les rôles métier. Aucune transaction ni notification externe. Avant production, brancher l’envoi des SMS puis intégrer le catalogue réel, la desserte et les frais routiers, puis les flux de paiement et de livraison.

## Suivi de commande

Le cycle de vie est décrit dans lib/flow.ts : reçue, en préparation, prête, en livraison, livrée. Le client peut annuler et le restaurant refuser tant que la commande n’est pas acceptée. Chaque transition est enregistrée dans demo_events ; la clé (order_id, step) empêche deux transitions concurrentes.

## Comptes et rôles

La connexion se fait par numéro burkinabè et code à six chiffres (cinq minutes, cinq essais, un envoi par minute et cinq par heure). Aucun fournisseur SMS n’est branché : le code s’affiche à l’écran avec `npm run dev`, ou avec YAMI_OTP_DEMO=1 en compilation locale. Sur Vercel, la connexion répond « pas encore disponible » tant que l’envoi n’est pas ajouté dans lib/sms.ts. Prévoir aussi une limite par adresse IP avant d’envoyer de vrais SMS.

Pour tester les comptes en local, attribuer `70000001 kitchen 1` et `70000002 courier`, puis exécuter `node tests/accounts.cjs`.

Un nouveau compte est client. Les rôles s’attribuent en ligne de commande : `npm run staff -- 70000000 kitchen 0` (0 Chez Awa, 1 Le Maquis, 2 Chez Fati), `npm run staff -- 70000001 courier`, ou `client` pour retirer un rôle. La commande vise Neon si DATABASE_URL est définie, sinon SQLite.

Dans /pro, la cuisine voit les commandes des comptes clients de son restaurant, sans adresse ni téléphone. Le livreur voit le quartier, puis l’adresse et le téléphone une fois la commande prise en charge ; une commande n’a qu’un livreur. Sans compte, /pro reste une simulation limitée aux commandes du navigateur, jamais transmises au personnel.

## Déploiement Vercel

Importer Armelrik/yami (main) avec le preset Next.js et Node 24. Configurer DATABASE_URL côté serveur avec la chaîne PostgreSQL Neon TLS de Yami. Isoler les prévisualisations sur une autre branche Neon. Ne jamais utiliser un préfixe NEXT_PUBLIC_ pour cette variable.

La commande Vercel `npm run vercel-build` initialise et vérifie le schéma dans une transaction avant compilation. La connexion doit permettre la création de tables et d’index. En local, `npm run db:init` lit également .env.local. Les commandes SQLite locales ne sont pas transférées.
