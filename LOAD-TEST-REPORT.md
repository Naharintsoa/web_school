# Rapport de validation PostgreSQL et de charge

## Résumé

Les tests ont utilisé PostgreSQL 17.12 dans un cluster local isolé, lié à
`127.0.0.1:55432`. Les scénarios de charge ont ciblé exclusivement
`sully_isolated_test_load`. La base de production n'a pas été contactée et
aucun déploiement n'a été effectué. Le cluster local a été arrêté après les
tests.

Le défaut de diffusion Socket.IO découvert pendant les essais a été corrigé :
Express pouvait modifier `req.path` après le montage du routeur, avant
l'événement `finish`. Le middleware capture maintenant le chemin, la méthode
et l'identifiant client avant de passer au routeur.

## Résultats

| Test | Résultat |
|---|---|
| Intégration PostgreSQL réelle, migrations et opérations métier | 5 réussis, 0 échec lors de l'exécution précédente sur la base de test isolée |
| Tests ciblés de synchronisation et de permissions Socket.IO | 4 réussis, 0 échec |
| Charge à 300 utilisateurs simulés | 300 authentifiés et 300 sockets actifs; 0 erreur HTTP/test |
| Charge à 500 utilisateurs simulés | 500 authentifiés et 500 sockets actifs; 0 erreur HTTP/test |
| Diffusion des changements à 300 sockets | 26 910 événements attendus et reçus |
| Diffusion des changements à 500 sockets | 74 850 événements attendus et reçus |

### Mesures de charge

Les utilisateurs ont lu les élèves, matières et classes. Un dixième d'entre
eux a créé, modifié puis supprimé un élève. Les connexions Socket.IO utilisaient
le transport WebSocket. L'authentification était rampée à un maximum de 20
requêtes simultanées; les 300 ou 500 sessions et sockets étaient ensuite
connectés en même temps.

| Mesure | 300 sessions | 500 sessions |
|---|---:|---:|
| Durée du scénario | 205,29 s | 363,47 s |
| Requêtes HTTP | 1 290 | 2 150 |
| Débit HTTP moyen | 6,3 req/s | 5,9 req/s |
| Connexion Socket.IO p95 | 1,82 s | 6,00 s |
| Authentification p95 | 23,10 s | 24,13 s |
| Lecture élèves p95 | 4,94 s | 9,83 s |
| Création élève p95 | 0,78 s | 2,76 s |
| Modification élève p95 | 0,86 s | 5,56 s |
| Suppression élève p95 | 0,70 s | 4,93 s |
| CPU moyen du processus serveur, normalisé sur 4 cœurs | 22,3 % | 21,5 % |
| RSS maximal du processus serveur | 112,8 MB | 130,4 MB |
| Retard p95 de boucle d'événements Node.js | 1,83 s | 1,89 s |
| Transactions PostgreSQL validées | 2 857 | 4 999 |
| Rollbacks / deadlocks PostgreSQL | 0 / 0 | 0 / 0 |

Sur l'ensemble des deux scénarios, l'échantillonnage Windows a observé environ
12,73 secondes de CPU cumulées pour les processus PostgreSQL et un pic de
working set d'environ 286,8 MB. Ces mesures PostgreSQL sont approximatives;
aucune métrique CPU native PostgreSQL ni télémétrie de serveur Render n'a été
disponible. Le test a aussi produit 800 avertissements de configuration SMTP
absente, uniquement parce que SMTP n'était pas configuré dans l'environnement
isolé.

## Défaut corrigé et vérification

Le test réel initial ne recevait aucun événement malgré des écritures réussies.
La cause était la lecture différée de `req.path` dans le callback `finish` :
un routeur Express monté avait déjà remplacé le chemin par son chemin local.
Le chemin complet et l'en-tête `X-Client-Id` sont maintenant capturés à
l'entrée du middleware. Un test de régression couvre les routeurs montés; les
tests ciblés et les deux scénarios complets ont ensuite confirmé une diffusion
exacte, sans erreur.

## Limites et suites requises

- Ces 300/500 utilisateurs sont des utilisateurs **simulés sur une seule
  machine**, pas des ordinateurs physiques. Le serveur, PostgreSQL et le
  générateur de charge étaient sur le même hôte Windows de 4 cœurs.
- Le test ne valide donc ni le Web dans un vrai navigateur, ni deux clients
  Electron sur des PC distincts, ni les conditions réseau d'une production.
- La charge mesurée présente des latences élevées, notamment 24 secondes au
  p95 pour l'authentification, près de 10 secondes au p95 pour la lecture des
  élèves à 500 sessions et près de 1,9 seconde de retard p95 de boucle
  d'événements. Ces résultats ne permettent pas de certifier la capacité
  production pour 300 à 500 utilisateurs; une optimisation et une nouvelle
  mesure sur une infrastructure de staging représentative sont nécessaires.
- Les tests multi-ordinateurs PC Windows/Web, les scénarios de coupure et
  reconnexion Internet, le redémarrage du serveur, les bulletins et autres
  parcours métier, ainsi que l'installation et la mise à jour Electron n'ont
  pas été exécutés.
- Aucun staging n'a été exposé au réseau local ni déployé. Les tests physiques
  devront attendre une autorisation distincte et un endpoint de staging isolé.
