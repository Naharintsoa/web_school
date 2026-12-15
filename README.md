## Installation du Collège Sully - Système de Gestion Scolaire

### Déploiement Render

- Runtime : Node ; Root Directory : racine du dépôt.
- Build : `npm ci --include=dev && npm run build` ; Start : `npm start`.
- Health Check Path : `/health` (200 si PostgreSQL répond, 503 sinon).
- Variables requises : `NODE_ENV=production`, `DATABASE_URL` (URL PostgreSQL)
  et `JWT_SECRET` (secret long et aléatoire). Pour initialiser une base vide,
  définir aussi `INITIAL_ADMIN_PASSWORD` comme secret dans Render. Ne pas
  enregistrer ces valeurs dans Git.
- Conserver le `JWT_SECRET` existant pour préserver les sessions. Les variables
  `SMTP_USER`, `SMTP_PASS`, `SMTP_HOST`, `SMTP_PORT`, `NOTIFY_EMAIL`,
  `REMOVEBG_API_KEY` et `OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_API_KEY`,
  `OLLAMA_TIMEOUT_MS`, `OLLAMA_MAX_RETRIES` sont facultatives selon les
  fonctionnalités utilisées. Le serveur Ollama local par défaut n'est pas
  accessible depuis Render.
- Le frontend et l'API sont servis par le même service ; aucun CORS supplémentaire
  n'est nécessaire dans cette configuration. Render fournit `PORT`.
- Les fichiers dans `server/uploads` sont éphémères sur Render sans stockage
  persistant ; prévoir une solution de stockage avant d'utiliser les photos.

L'initialisation ne supprime plus de matières et ne réinitialise pas leurs
enseignants. Les matières par défaut ne sont ajoutées que si la table est vide.
En cas de doublons incompatibles avec l'index, le démarrage échoue et la
transaction est annulée : examiner les données sans les supprimer
automatiquement. Sauvegarder la base et tester les migrations sur une copie
avant de connecter des données existantes.
Sur une base vide, l'initialisation crée les tables, les rôles, les matières,
les modèles de documents, les enseignants principaux par classe et un compte
administrateur `admin`. Son mot de passe provient de `INITIAL_ADMIN_PASSWORD` ;
il n'existe pas de mot de passe par défaut dans le code. Une base vierge ne
contient aucun élève ni aucune note.
Le déploiement Render utilise la base PostgreSQL gratuite existante
`college-sully-local`, qui doit être vierge avant le premier démarrage. Elle expire
30 jours après sa création, ne fournit pas de sauvegardes et Render la supprime
après un délai de grâce de 14 jours si elle n'est pas mise à niveau. Elle ne
convient pas à des données scolaires à conserver ; choisir un plan PostgreSQL
payant avant d'y saisir des données réelles.
La connexion PostgreSQL en production désactive actuellement la vérification
du certificat TLS ; vérifier et corriger ce point avant la mise en production.

### Application Windows (Electron)

Le client Windows est un shell Electron qui ouvre le même site HTTPS que la
version Web. Il n'embarque ni backend Node, ni identifiants PostgreSQL, ni base
locale ; les comptes, rôles et données restent gérés par le serveur central.
L'adresse par défaut est `https://web-school-izrk.onrender.com/`. En
développement, `SULLY_SERVER_URL` peut la remplacer ; une URL non HTTPS est
refusée dans une application empaquetée.

Après `npm ci`, compiler l'installateur Windows depuis Windows avec
`npm run desktop:win`. Le fichier NSIS est produit dans `release/` ; il crée un
raccourci Bureau et Menu Démarrer et prend en charge la désinstallation.
Déployer d'abord les modifications du serveur Node et du frontend sur Render
pour activer la synchronisation ; l'installateur utilise ensuite ce même site.
`npm run desktop` lance le shell avec l'URL de production. Pour tester une
instance de développement, définir `SULLY_SERVER_URL=http://localhost:5173`
avant de lancer `npm run desktop`.

L'installateur est actuellement non signé. Il faut un certificat de signature
de code Windows pour distribuer une version de confiance et activer les mises à
jour automatiques ; aucun mécanisme de mise à jour automatique n'est activé
tant que ce certificat n'est pas disponible. Une nouvelle version doit pour
l'instant être distribuée et installée manuellement.

Après `npm run build`, exécuter les tests serveur avec
`node --test server\tests\deployment.test.js server\tests\auth-and-students.test.js server\tests\db-initialization.test.js`.

Le client conserve en mémoire certaines réponses API et les revalide auprès du
serveur avant chaque réutilisation. Les lectures simultanées identiques sont
regroupées ; les écritures invalident le cache et ne sont pas rejouées en cas
d'erreur réseau. Socket.IO authentifié signale désormais aux autres clients les
écritures API réussies et les reconnexions ; l'en-tête indique l'état du serveur
et propose un rechargement explicite. Les vues ouvertes ne sont pas encore
réconciliées automatiquement et une actualisation peut perdre un formulaire
non enregistré. Aucune file d'écritures hors ligne n'est fournie. Ces
notifications sont diffusées par l'instance Node en cours ; un déploiement
horizontal multi-instance exige un adaptateur partagé Socket.IO (par exemple
Redis) ou une diffusion PostgreSQL.
Avec Node 22, tester le cache avec
`node --experimental-strip-types --test server\tests\api-client-cache.test.js`.

Les pages de classes et de sélection des notes chargent uniquement les effectifs
par classe ; les professeurs principaux sont chargés en une seule requête.
La liste principale charge un aperçu des élèves, affiche 50 lignes par page et
recherche parmi tous les aperçus. Les photos intégrées sont chargées à la
demande, sans cache persistant ; la fiche complète est chargée avant édition.
La liste complète des fiches reste nécessaire pour la recherche de fratries,
et les photos originales sont encore chargées pour les vues de classe. Les
archives complètes sont chargées uniquement à leur ouverture. Le module Excel
est chargé lors du premier import ou export.
Avec Node 22, vérifier la pagination avec
`node --experimental-strip-types --test server\tests\pagination.test.js`.

Le tableau de bord affiche les classes configurées et les élèves de l'année
et de l'établissement sélectionnés, selon les permissions du compte. Les
fiches, effectifs et anniversaires sont rechargés à l'ouverture ou via
Actualiser. Le suivi regroupe les dates d'entrée des élèves présents dans
l'année sélectionnée : les dates invalides ou absentes sont comptées à part.
La promotion conserve la date d'entrée initiale ; ce graphique n'est donc ni
un historique complet ni une progression vers un objectif d'inscription.
Le nombre et les anniversaires du personnel sont indisponibles : l'application
ne dispose pas d'un registre de personnel avec dates de naissance.
Avec Node 22, vérifier les calculs avec
`node --experimental-strip-types --test server\tests\dashboard-data.test.js`.

Dans Gestion des classes, une carte ouvre directement les documents de sa
classe. L'impression multiple Sully propose les options vérifiées dans EduTool
pour 2024-2025, 2025-2026 et 2026-2027 ; les autres années et l'Annexe ne
reçoivent pas de configuration supposée. Les badges, cartes, certificats,
couvertures de bilan et certificat de reboisement utilisent les modèles Twig
modifiables dans Options > Templates. Le bilan imprime uniquement sa couverture,
pas le dossier complet. Pour le CP, l'impression multiple propose la grille
existante et une couverture simplifiée, chacune avec son modèle Twig ; aucune
note n'y est importée. Les autres couvertures restent inchangées.
Les variables du bilan comprennent `student`, `schoolYear`, `school.logoUrl`,
`bilan.fullName`, `bilan.dateOfBirth` et `bilan.careerGrid` (cycles et classes).
Les modèles personnalisés sont conservés en base lors du redémarrage ; utiliser
Réinitialiser dans Templates pour retrouver le modèle par défaut.
Pour personnaliser entièrement un certificat, ouvrir son modèle dans
Options > Templates, puis choisir **Personnalisation complète**. Le code
HTML, les styles CSS et les expressions Twig deviennent modifiables ; l'aperçu
utilise la même mise en page que l'impression. Les modèles non convertis
conservent leur rendu historique. Avant d'enregistrer un ancien modèle converti,
vérifier que son code contient bien le logo et la signature souhaités : ils ne
sont plus ajoutés automatiquement. Conserver le commentaire
`<!-- sully:custom-certificate -->` pour rester en mode personnalisable.

Pour le badge, choisir également **Personnalisation complète** dans son
template et conserver `<!-- sully:custom-badge -->`. L'aperçu utilise une photo
fictive et le même rendu que l'impression ; enregistrer pour appliquer les
changements. La pagination reste à huit badges par feuille par défaut ; on peut
ajouter dans `<head>` `<meta name="sully-badges-per-page" content="1">`
(de 1 à 8) puis adapter `.print-page.badges` et `.print-cell` dans le CSS.
Les badges non convertis conservent leur mise en page existante.

Les variables disponibles comprennent `student.firstName`, `student.lastName`,
`student.birthCity`, `student.dateOfBirth`, `student.grade`,
`student.matricule`, `student.enrollmentDate`,
`student.parentInfo.fatherName`, `student.parentInfo.motherName`,
`school.name`, `school.logoUrl`, `schoolYear` et `today`. Twig permet aussi
les conditions et les boucles. La syntaxe Twig est vérifiée à l'enregistrement ;
consulter l'aperçu pour les erreurs de rendu et de mise en page.

Les certificats conservent par défaut leur nombre habituel par feuille. Pour
le modifier, ajouter dans `<head>` par exemple
`<meta name="sully-certificates-per-page" content="1">` (de 1 à 8), et adapter
dans le CSS du modèle les classes `.print-page`, `.print-cell` et, pour les
certificats de scolarité ou radiation, `.print-page.certificates` et `.page`.
Les règles `@page` peuvent définir les dimensions et l'orientation à imprimer.
Les images et polices doivent être locales ou intégrées en `data:` ; les
scripts et ressources externes sont bloqués dans le document imprimable.
L'aperçu des modèles n'exécute pas de scripts et bloque les images externes ;
il signale les images indisponibles et les documents trop grands pour une case.
Dans l'aperçu des badges, choisissez un élève puis réglez zoom et cadrage
horizontal/vertical. Enregistrez avant de changer d'élève ou d'imprimer.
Les cadrages sont conservés en base par élève, y compris lors de la promotion
et de la restauration d'une archive ; leur modification exige `students:edit`.
Un modèle de badge personnalisé doit placer la photo dans `.badge-photo`
avec une balise `img` pour que le cadrage fonctionne ; le cadrage contrôle
la position et le zoom de cette image. En mode entièrement personnalisable,
un modèle sans ce cadre peut être imprimé après avertissement, mais les
réglages de cadrage ne lui sont pas appliqués. Le même aperçu sert
à l'impression ou à l'enregistrement en PDF.
Tester les options par classe avec
`node --experimental-strip-types --test server\tests\class-print-options.test.js`.

### Sauvegarde et restauration

Administration > **Sauvegarde & Restauration** (Super Administrateur uniquement).
Une sauvegarde `.sullybak` (JSON compressé) contient toutes les tables PostgreSQL,
les fichiers de `server/uploads` et un instantané non secret de la configuration.
Les secrets (`DATABASE_URL`, `JWT_SECRET`, `.env`) et le code source (déployé
depuis GitHub) n'en font pas partie ; le fichier contient en revanche les données
scolaires et les comptes : à conserver en lieu sûr. Les sauvegardes sont stockées
en base (elles comptent dans la capacité PostgreSQL), téléchargeables ou
importables depuis un fichier, et chaque opération est historisée.

Avant import ou restauration, le fichier est vérifié : format, version du schéma
(une sauvegarde plus récente que l'application est refusée), somme de contrôle,
nombre de lignes et empreinte de chaque fichier. La restauration exige le mot de
passe du compte et la saisie de `RESTAURER`, crée d'abord une sauvegarde de
sécurité (les 3 dernières sont conservées), puis remplace la base en une seule
transaction : en cas d'erreur, rien n'est modifié. Les fichiers sont remplacés
juste après. Tester avec `node --test server\tests\backup.test.js` (mêmes
variables d'environnement que `postgres-integration.test.js`).

### Migrations et limites actuelles

Au démarrage, le serveur applique automatiquement les migrations dans une
transaction : `002_student_versions.sql` et `003_grade_versions.sql` ajoutent
des versions aux élèves et aux notes ; `004_archive_grades.sql` conserve les
notes des nouvelles archives ; `005_exam_documents.sql` crée le stockage
PostgreSQL des sujets d'examen ; `006_badge_photo_crop.sql` ajoute les cadrages
des photos de badges. Les notes déjà absentes d'anciennes archives
ne peuvent pas être reconstituées automatiquement.

Les modifications et suppressions de fiches élèves, notes et sujets exigent
leur version courante. Une version périmée entraîne une réponse 409 : recharger
les données avant de réessayer. Les sujets sont limités à 15 Mo par fichier ;
leur stockage compte dans la capacité PostgreSQL. Les anciens sujets locaux
accessibles sont copiés lors de l'ouverture par un gestionnaire ; les originaux
locaux ne sont pas supprimés. Les URL `blob:` expirées ne peuvent pas être
récupérées automatiquement : conserver ou retrouver les fichiers originaux.

Les comptes parents ne peuvent pas accéder aux données élèves ou notes avant
la mise en place d'un lien parent-enfant sécurisé. Les professeurs peuvent lire
les sujets mais ne peuvent pas les gérer avec les rôles par défaut. Le conseil
de classe par QR code nécessite désormais une connexion et les droits sur les
notes.

Avant déploiement sur Render : sauvegarder la base, vérifier la restauration
sur une copie isolée, tester les migrations et les droits existants sur cette
copie, puis faire valider explicitement le déploiement. Ne pas déployer ces
changements comme solution complète tant que les tests fonctionnels restants
ne sont pas terminés. Le cache ne synchronise pas les pages déjà ouvertes ;
aucune file de modifications hors ligne n'est fournie. Certaines vues chargent encore les photos originales
en totalité.

Le test PostgreSQL `server\tests\postgres-integration.test.js` nécessite une
base **locale vierge et exclusivement dédiée aux tests** nommée
`sully_isolated_test` ou `sully_isolated_test_<suffixe>`. Définir
`SULLY_ISOLATED_TEST_DATABASE_URL` avec son URL locale et
`SULLY_ALLOW_ISOLATED_DB_TESTS=1`, puis exécuter
`node --test server\tests\postgres-integration.test.js`. Le test refuse une
base non vierge et ne doit jamais être utilisé sur une base de production.

1. Ouvrez une invite de commande (cmd) ou PowerShell

2. Créez un nouveau dossier pour le projet et accédez-y :
```cmd
mkdir college-sully
cd college-sully
```

3. Clonez le projet (ou copiez tous les fichiers dans ce dossier)

4. Installez les dépendances :
```cmd
npm install
```

5. Lancez le serveur de développement :
```cmd
npm run dev
```

6. Ouvrez votre navigateur à l'adresse indiquée (généralement http://localhost:5173)

### Structure du projet
```
college-sully/
├── src/
│   ├── components/     # Composants React
│   ├── constants/      # Constantes et traductions
│   ├── hooks/          # Hooks React personnalisés
│   ├── services/       # Services API
│   └── types/          # Types TypeScript
├── public/            # Fichiers statiques
└── package.json       # Configuration du projet
```#   w e b _ s c h o o l  
 