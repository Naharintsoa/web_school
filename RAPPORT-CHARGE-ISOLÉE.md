# Rapport de validation PostgreSQL et de charge isolée

## Périmètre et environnement

- Tests exécutés localement sur PostgreSQL 17.12, base dédiée `sully_isolated_test_load`.
- Le serveur PostgreSQL et le serveur applicatif écoutaient uniquement sur `127.0.0.1`. Aucun trafic ni identifiant de production n'a été utilisé.
- Hôte de test : 4 processeurs logiques. Le serveur applicatif et le générateur de charge partageaient cette machine.
- La charge a été générée par le runner Node.js `server/tests/isolated-load-runner.js`, et non par k6.
- Le runner authentifie les utilisateurs, ouvre les sockets, effectue les lectures élèves/matières/classes, puis réalise des créations, modifications et suppressions d'élèves avec vérification de diffusion Socket.IO.

## Résultats PostgreSQL fonctionnels

La suite `server/tests/postgres-integration.test.js` a réussi : **5 tests réussis, 0 échec**. Elle a exercé l'initialisation idempotente, la persistance, les conflits de versions, les notes et l'archivage, ainsi que les permissions et la déduplication sur PostgreSQL réel.

## Scénarios de charge

Les connexions sont établies avec une concurrence maximale de 20 connexions simultanées durant la phase d'authentification. Après cette phase, toutes les sessions du scénario sont maintenues connectées par Socket.IO pendant les lectures et les écritures.

| Mesure | 300 sessions | 500 sessions |
|---|---:|---:|
| Durée du scénario | 205,29 s | 363,47 s |
| Authentifications réussies | 300/300 | 500/500 |
| Connexions Socket.IO simultanées | 300 | 500 |
| Requêtes HTTP | 1 290 (6,3 req/s) | 2 150 (5,9 req/s) |
| Latence login p50 / p95 / p99 | 11 965 / 23 101 / 25 526 ms | 12 404 / 24 135 / 26 019 ms |
| Lecture élèves p50 / p95 | 4 565 / 4 941 ms | 8 980 / 9 828 ms |
| Créations / modifications / suppressions | 30 / 30 / 30 réussies | 50 / 50 / 50 réussies |
| Latence création p95 | 775 ms | 2 765 ms |
| Latence modification p95 | 865 ms | 5 560 ms |
| Latence suppression p95 | 701 ms | 4 930 ms |
| Événements de synchronisation attendus / reçus | 26 910 / 26 910 | 74 850 / 74 850 |
| Erreurs applicatives ou protocole recensées | 0 | 0 |
| CPU serveur (utilisation normalisée, mesure du runner) | 22,3 % | 21,5 % |
| RSS maximal du serveur applicatif | 112,8 MB | 130,4 MB |
| Retard p95 / max de boucle d'événements | 1 831 / 2 527 ms | 1 891 / 4 110 ms |
| Backends PostgreSQL après scénario | 11 | 11 |
| Commits / rollbacks / deadlocks observés | 2 857 / 0 / 0 | 4 999 / 0 / 0 |

Les latences de lecture matière et classe étaient comparables à celles des lectures élèves dans chaque scénario. Les métriques PostgreSQL de commits et de tampons sont des différences entre les relevés avant/après ; `numbackends` est un relevé après le scénario, pas le pic de connexions.

## Interprétation et limites

- Ces essais démontrent que ce serveur local a pu maintenir 300 puis 500 sockets authentifiés et vérifier la diffusion de chaque notification attendue. Ils ne démontrent **pas** que le service satisfait un objectif de qualité pour 300–500 utilisateurs : à 500 sessions, les lectures p95 approchent 9,8 s et les écritures p95 atteignent 4,9–5,6 s. Même à 300 sessions, les ouvertures de session sont lentes.
- Il s'agit d'une charge concentrée sur une seule machine, avec des phases de connexion, de lectures concurrentes et d'écritures, pas d'un test de longue durée ou d'une simulation réseau réaliste. Le générateur et le serveur partageant le même hôte, les temps comprennent aussi la contention locale.
- La mesure CPU de PostgreSQL n'est pas fiable dans cet environnement et n'est donc pas rapportée. Les relevés de connexions/transactions ne remplacent pas une supervision PostgreSQL avec métriques de CPU, mémoire, pool et latence par requête.
- Les tests multi-machines réels (deux installations Windows et un navigateur Web), les tests de perte/rétablissement d'Internet, le redémarrage serveur, les tests de production, le déploiement et le test de restauration ne sont pas couverts par ce rapport. Aucun serveur n'a été exposé au réseau local ou déployé.
- Le SMTP n'était pas configuré dans l'environnement isolé ; les notifications par courriel ont été désactivées. Cela n'a pas empêché les authentifications, mais la charge ne mesure pas un service SMTP.
- Les premières tentatives du runner avaient expiré pendant l'authentification et ne sont pas incluses dans les résultats mesurés. Seul le scénario final ayant authentifié toutes les sessions est présenté.

## Conclusion

Résultat fonctionnel local : **300/300 puis 500/500 connexions Socket.IO établies, sans erreur recensée, et diffusion complète des notifications d'écriture**. Résultat de performance : **à optimiser avant de considérer la cible de 300–500 utilisateurs acceptable**, notamment l'authentification, les lectures sous forte concurrence et la latence de boucle d'événements. Une validation de staging et des tests multi-ordinateurs restent nécessaires avant toute conclusion sur l'environnement de production.
