# College Sully — rapport de sécurité

Date de l’audit : 14 décembre 2026

Périmètre : dépendances npm du lockfile, authentification et synchronisation, shell Electron, configuration Render/PostgreSQL et sauvegardes. Aucun secret n’a été lu ou inclus dans ce rapport.

## Résumé

`npm audit --json` a signalé **48 groupes de dépendances vulnérables** : 3 critiques, 23 élevées, 19 modérées et 3 faibles. L’audit de production (`npm audit --omit=dev`) en compte 18 : 2 critiques, 12 élevées et 4 modérées. Aucun `npm audit fix` ni remplacement global de dépendances n’a été exécuté.

Le seul problème de sécurité applicatif signalé par l’audit de code était l’autorisation média automatique dans Electron. Il est corrigé localement : seuls les appels média du document principal, à l’origine HTTPS attendue, peuvent maintenant afficher une demande de consentement explicite; les aperçus Twig n’ont plus `allow-same-origin`. La nouvelle version Electron n’a pas encore été publiée.

## Dépendances signalées

Les groupes ci-dessous sont ceux retournés par le lockfile au moment de l’audit. Un groupe peut correspondre à plusieurs avis et chemins transitifs; les comptes npm ne sont donc pas le nombre de vulnérabilités distinctes au niveau applicatif.

### Critiques

| Dépendance installée | Chemin | Avis et risque | Remédiation npm |
|---|---|---|---|
| `locutus@2.0.39` | `twig@1.15.4` (production) | RCE via `call_user_func_array` et `create_function`, ainsi que pollution de prototype (`GHSA-fp25-p6mj-qqg6`, `GHSA-vh9h-29pq-r5m8`, `GHSA-vc8f-x9pp-wf5p`, `GHSA-4mph-v827-f877`). | La résolution proposée par npm est `twig@3.0.0`, changement majeur à valider sur tous les modèles Twig. |
| `proxy-addr@2.0.7` | `express@4.22.1` (production) | Usurpation d’adresse IP pour certains sous-réseaux IPv4-mappés IPv6 (`GHSA-jqcg-44mw-7w3h`). | Mise à jour corrective disponible dans la plage déclarée par Express. |
| `cross-spawn@7.0.6` | Electron Builder, ESLint et outils (développement) | Injection de commandes Windows (`GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f`). | Correctif transitif disponible. |

### Élevées

| Dépendance installée | Chemin | Risque principal | Remédiation npm |
|---|---|---|---|
| `body-parser` | Express (production) | Déni de service sur des corps compressés ou des limites invalides. | Correctif transitif disponible. |
| `brace-expansion` | Dépendances transitives | Déni de service par expansion de motifs. | Correctif transitif disponible. |
| `browserslist` | Outils de build | Avis de sécurité dans la résolution de compatibilité navigateur. | Correctif transitif disponible. |
| `engine.io@6.6.6` | `socket.io@4.8.3` (production) | Épuisement de connexions/mémoire et déni de service WebSocket/polling. | Correctifs transitifs disponibles. |
| `flatted` | Dépendances transitives | Récursion non bornée et pollution de prototype. | Correctif transitif disponible. |
| `glob` | Outils de build | Avis de sécurité dans le traitement de motifs/fichiers. | Correctif transitif disponible. |
| `js-yaml` | Outils de build | Pollution de prototype et déni de service. | Correctif transitif disponible. |
| `minimatch` | `twig@1.15.4` et outils | ReDoS sur des motifs glob. | La résolution Twig recommandée est majeure. |
| `multer@2.1.1` | API d’upload (production) | Déni de service, course de `fileFilter` et contournement de limite de fichier. | Correctif disponible; ajouter des tests d’upload avant mise à jour. |
| `nanoid` | Dépendances transitives | Avis de sécurité sur les générateurs et tailles personnalisées. | Correctif transitif disponible. |
| `nodemailer@8.0.5` | Courriel (production) | Injection d’en-têtes, contournements d’accès fichier/URL, validation de destinataires, DoS et validation TLS OAuth2. | npm propose Nodemailer 10.x; changement majeur à vérifier avec le service mail. |
| `picomatch` | Outils de build | Déni de service par motif. | Correctif transitif disponible. |
| `postcss` | Build CSS (développement) | XSS dans la sérialisation CSS et autres avis. | Mise à jour corrective disponible. |
| `react-router@7.14.0` | `react-router-dom@7.14.0` (production) | Avis couvrant RCE de désérialisation, CSRF, XSS, redirections et DoS. | Correctif disponible à partir de versions 7.18.x; vérifier les migrations de route. |
| `react-router-dom@7.14.0` | Dépendance directe (production) | Même famille d’avis React Router. | Correctif compatible disponible. |
| `rollup` | Vite (développement) | Écriture arbitraire de fichier via traversée de chemin. | Correctif transitif disponible. |
| `socket.io-parser@4.2.6` | Socket.IO (production) | Épuisement mémoire lié aux pièces jointes (`GHSA-2m8v-j782-fhvr`). | Correctif transitif disponible. |
| `source-map-js` | Outils de build | Déni de service via offsets de source maps. | Correctif transitif disponible. |
| `tar` | Outils d’empaquetage | Plusieurs avis sur l’extraction/traitement d’archives. | Correctif transitif disponible. |
| `twig@1.15.4` | Dépendance directe (production) | Dépendances `locutus` et `minimatch` vulnérables. | Passage majeur à Twig 3 requis par npm. |
| `vite` | Build frontend (développement) | Contournements de règles du serveur de développement et autres avis. | Mise à jour corrective compatible disponible. |
| `ws` | Socket.IO (production) et outils | Divulgation mémoire et dénis de service. | Correctif transitif disponible. |
| `xlsx@0.18.5` | Import/export Excel (production) | Pollution de prototype et ReDoS (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`). | Aucun correctif disponible dans le paquet npm actuel (`fixAvailable: false`); ne pas remplacer par un fork non vérifié. |

### Modérées et faibles

Les groupes modérés signalés sont : `@anthropic-ai/sdk`, `@babel/helpers`, `@electron/asar`, `@electron/universal`, `@humanfs/node`, `ajv`, `app-builder-lib`, `dmg-builder`, `electron-builder`, `electron-builder-squirrel-windows`, `electron-winstaller`, `engine.io-client`, `esbuild`, `postcss-selector-parser`, `qs`, `rimraf`, `socket.io-adapter`, `temp` et `yaml`.

Les groupes faibles sont : `@babel/core`, `@eslint/plugin-kit` et `eslint`.

## Autres risques de production

1. **Vérification TLS PostgreSQL désactivée.** [server/db.js](./server/db.js) configure `rejectUnauthorized: false` en production. La connexion est chiffrée, mais le certificat serveur n’est pas validé; corriger et tester avec le certificat du fournisseur avant le déploiement.
2. **Sauvegardes et capacité Render.** [render.yaml](./render.yaml) déclare une base PostgreSQL gratuite de 1 Go. Le README indique qu’elle n’offre pas de sauvegardes gérées et peut expirer; les fichiers sous `server/uploads` sont éphémères. Les sauvegardes Sully incluent la base et les fichiers disponibles, mais sont stockées dans la même base. Prévoir une base avec sauvegardes durables et un stockage persistant/distant des fichiers.
3. **Synchronisation.** Les événements Socket.IO transmettent des invalidations, pas les enregistrements. Les pages ouvertes demandent encore une actualisation explicite; les événements manqués après reconnexion ne sont pas récupérés par un journal durable. Les notifications ne sont partagées qu’au sein d’une instance Node; un déploiement multi-instance doit configurer un adaptateur partagé.
4. **Concurrence.** Les versions de lignes protègent certaines modifications d’élèves et de notes. Les autres ressources ne disposent pas toutes de contrôle de version ou de résolution explicite de conflits.
5. **Mises à jour Windows.** L’installateur actuel n’est pas signé; le mécanisme de mise à jour automatique reste désactivé. Ne pas activer les mises à jour distribuées avant d’avoir une signature de code et une vérification d’intégrité.

## Vérifications et limites

- `npm audit --json` : 48 groupes au total; `npm audit --omit=dev` : 18 groupes de production.
- Build Vite, type-check TypeScript et tests serveur locaux (71 réussis, tests dépendants de PostgreSQL exclus). Les tests ciblés de synchronisation/cache/permissions média (5) et les tests de cache API (8) réussissent également.
- `npm run lint` reste en échec sur des erreurs préexistantes, notamment dans `TemplatesPage.tsx`; aucun `eslint --fix` global n’a été lancé.
- `/health` répond `{"status":"ok"}` au moment du contrôle; cela confirme que le serveur répond à une requête et que sa base répond, mais ne valide ni sauvegardes ni restauration.
- Aucun `RENDER_API_TOKEN`, `DATABASE_URL`, ni URL de base PostgreSQL de test isolée n’était disponible dans l’environnement. Aucun déploiement, accès au tableau de bord Render, sauvegarde PostgreSQL ou test de restauration n’a donc été effectué. Ne pas considérer le commit de ce rapport comme une approbation de mise en production.
