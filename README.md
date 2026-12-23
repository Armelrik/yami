# Yami

Site Next.js de démonstration pour Ouagadougou. Utiliser Node.js 24 et npm.

- Installer avec `npm ci`, puis démarrer avec `npm run dev`.
- Exécuter `npm test` et `npm run build`. Lancer la compilation avec `npm start`.
- Sur une instance locale de test au port 3000, exécuter `node tests/smoke.cjs` avec Chromium installé (chemin configurable via CHROMIUM). Ce parcours crée deux commandes de démonstration et les mène jusqu’à la livraison.

## Données

Sans DATABASE_URL, le serveur initialise SQLite dans .data. Pour Neon, exécuter schema.sql sur une branche de développement puis renseigner DATABASE_URL dans .env.local côté serveur et redémarrer. Les deux bases sont indépendantes. Les commandes et les devis contiennent le repère fourni, éventuellement des coordonnées GPS. Utiliser des données fictives et prévoir une politique de purge avant tout test public.

## Périmètre

Le catalogue et le barème fixe de la maquette résident dans lib/core.ts. Le premier panier contient un riz gras. Les avantages peuvent être composés via Benefit. Les commandes de simulation sont isolées par cookie de navigateur. Les droits dans lib/access.ts préparent les rôles métier. Aucune identité vérifiée, transaction, affectation de livreur ou notification externe. Avant production, intégrer la vérification SMS, les comptes et leurs habilitations, le catalogue réel, la desserte et les frais routiers, puis les flux de paiement et de livraison.

## Suivi de commande

Le cycle de vie est décrit dans lib/flow.ts : reçue, en préparation, prête, en livraison, livrée. Le client peut annuler et le restaurant refuser tant que la commande n’est pas acceptée. Chaque transition est enregistrée dans demo_events ; la clé (order_id, step) empêche deux transitions concurrentes. La page /pro simule la cuisine et le livreur, uniquement sur les commandes du même navigateur : le rôle y est déclaratif et devra être remplacé par des comptes authentifiés.

## Déploiement Vercel

Importer Armelrik/yami (main) avec le preset Next.js et Node 24. Configurer DATABASE_URL côté serveur avec la chaîne PostgreSQL Neon TLS de Yami. Isoler les prévisualisations sur une autre branche Neon. Ne jamais utiliser un préfixe NEXT_PUBLIC_ pour cette variable.

La commande Vercel `npm run vercel-build` initialise et vérifie le schéma dans une transaction avant compilation. La connexion doit permettre la création de tables et d’index. En local, `npm run db:init` lit également .env.local. Les commandes SQLite locales ne sont pas transférées.
