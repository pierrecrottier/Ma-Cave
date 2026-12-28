# Ma cave, étape 1 : prototype chiffré. Plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une appli installable (iPhone et Android) où l'on crée un mot de passe, déverrouille, verrouille, crée et modifie une fiche vin, sauvegarde et restaure, le tout chiffré et hors connexion.

**Architecture:** modules JavaScript natifs (ES modules) sans dépendance. La logique (chiffrement, coffre, sauvegarde, fiche, verrouillage) est séparée de l'interface et testable sous Node. Le coffre ne parle qu'à un « adaptateur de stockage » : mémoire pour les tests, IndexedDB dans l'appli. Seul un blob chiffré est stocké, jamais de nom de vin en clair.

**Tech Stack:** HTML, CSS, JavaScript (ES modules), Web Crypto, IndexedDB, service worker. Tests : `node --test` (Node 24, intégré, aucune dépendance installée).

**Spec:** `docs/superpowers/specs/2026-12-28-ma-cave-design.md` et `cahier-des-charges-ma-cave.md` (v0.4, sections 2 à 5 et 8).

## Global Constraints

- Aucun framework, script, police ni ressource tiers. Aucun `<script>` ni `style=` en ligne : tout en fichiers `.js` et `.css`.
- CSP : `default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; form-action 'none'` (balise `<meta http-equiv="Content-Security-Policy">` dans `index.html`).
- AES-256-GCM, clé de données aléatoire, vecteur d'initialisation (12 octets) neuf à chaque écriture.
- Clé de données chiffrée par une clé dérivée du mot de passe : PBKDF2-SHA-256, sel aléatoire (16 octets), **600 000 itérations minimum**.
- Mot de passe : 8 caractères minimum, jamais enregistré. Aucune récupération en cas d'oubli.
- Au verrouillage : clés et affichage effacés. Verrouillage manuel et après **10 minutes** d'inactivité, y compris en arrière-plan (pas de verrouillage immédiat en quittant l'appli).
- Sauvegarde : fichier `cave-AAAA-MM-JJ.json`, ne contient en clair que la version du format (plus sel et paramètres). L'appli ne remplace rien avant d'avoir déchiffré la sauvegarde.
- Rappel de sauvegarde si des modifications ne sont pas sauvegardées depuis **7 jours**.
- Interface en français, typographie française (apostrophes courbes). Numéro de version affiché.
- Données fictives uniquement. `.gitignore` bloque `*.csv`, `cave-*.json`, `*.zip`, `vivino*`.
- Rien n'est mis en ligne ni poussé vers GitHub sans accord explicite de l'utilisateur.

## Review Focus

- Mot de passe vide, de 7 caractères, ou avec des accents et des emojis (« é », « 🍷 ») : doit être refusé ou accepté de façon cohérente, et déchiffrer à l'identique après verrouillage.
- Sauvegarde corrompue, tronquée, d'une autre version du format ou n'étant pas du JSON : message clair, cave actuelle intacte.
- Mauvais mot de passe répété : rien n'est ouvert, rien n'est détruit, les données chiffrées restent identiques octet pour octet.
- Verrouillage automatique après une mise en veille ou un long passage en arrière-plan : la minuterie ne doit pas être « gelée » par le navigateur ; on compare les heures, on ne compte pas les secondes.
- Deux onglets ou deux fenêtres ouverts en même temps : la seconde écriture ne doit pas écraser silencieusement la première (au minimum, détection par numéro de révision).

## Test sur téléphone (point d'attention)

Web Crypto, le service worker et l'installation ne fonctionnent que sur une adresse sécurisée (HTTPS ou `localhost`). Un téléphone sur le Wi-Fi ne peut pas ouvrir l'ordinateur en `http://192.168...`. Les tests sur téléphone demandent donc une **mise en ligne d'essai** (GitHub Pages, données fictives uniquement). **Cette mise en ligne ne se fait qu'avec l'accord de l'utilisateur.** La tâche 10 s'arrête avant, pour le demander.

---

### Task 1: Squelette du projet

**Files:**
- Create: `index.html`, `manifest.webmanifest`, `css/app.css`, `js/main.js`, `js/version.js`, `package.json`, `.gitignore`, `README.md`, `tools/serve.mjs` (serveur statique local sur `http://localhost:8080`, outil de développement seulement, sans dépendance)
- Test: `tests/csp.test.js`

**Interfaces:**
- Produces: `js/version.js` exporte `VERSION = "0.1.0"`. `package.json` : `"type": "module"`, script `test` = `node --test tests/`.

- [ ] **Step 1: Écrire `tests/csp.test.js`** : lit `index.html` et vérifie (a) la présence exacte de la CSP du cahier, (b) l'absence de `<script>` sans `src`, (c) l'absence de `style=` et de `<style>`, (d) qu'aucune URL `http://` ou `https://` n'apparaît dans `index.html`, `manifest.webmanifest`, `css/` et `js/`.
- [ ] **Step 2: Lancer** `npm test` ; attendu : échec (fichiers absents).
- [ ] **Step 3: Créer le squelette** : `index.html` en français (`lang="fr"`, `viewport-fit=cover`, `theme-color` `#7A1F35`), CSP, `<link rel="stylesheet" href="css/app.css">`, `<script type="module" src="js/main.js">`. `css/app.css` reprend les couleurs des maquettes (bordeaux `#7A1F35`, fond `#F7F3EE`, encre `#231A1C`, ligne `#E4DACF`) et une pile de polices système (serif pour les titres, sans-serif pour le texte). `manifest.webmanifest` : nom « Ma cave », `display: standalone`, `lang: fr`, icônes de la tâche 9. `.gitignore` comme dans les contraintes. `git init` local.
- [ ] **Step 4: Lancer** `npm test` ; attendu : PASS.
- [ ] **Step 5: Commit** `git commit -m "chore: squelette du projet"`.

Note : les polices Fraunces et Inter des maquettes ne sont pas incluses ici. Les embarquer demande de les télécharger : à proposer à l'utilisateur plus tard (étape 2), la pile système suffit pour l'étape 1.

### Task 2: Chiffrement (`js/crypto.js`)

**Files:**
- Create: `js/crypto.js`
- Test: `tests/crypto.test.js`

**Interfaces:**
- Produces :
  - `ITERATIONS = 600000`
  - `deriveKey(password: string, salt: Uint8Array, iterations?: number): Promise<CryptoKey>` (PBKDF2-SHA-256, usage `wrapKey`/`unwrapKey`/`encrypt`/`decrypt` selon besoin)
  - `generateDataKey(): Promise<CryptoKey>` (AES-GCM 256, extractible uniquement pour l'emballer)
  - `wrapDataKey(dataKey, passwordKey): Promise<{iv: Uint8Array, wrapped: Uint8Array}>` et `unwrapDataKey(wrapped, iv, passwordKey): Promise<CryptoKey>` (rejette si mauvais mot de passe)
  - `encryptJson(dataKey, value): Promise<{iv: Uint8Array, data: Uint8Array}>` (nouvel `iv` à chaque appel) et `decryptJson(dataKey, {iv, data}): Promise<any>`
  - `toBase64(bytes)` / `fromBase64(text)`

- [ ] **Step 1: Tests** : aller-retour `encryptJson`/`decryptJson` avec des accents et un emoji ; deux chiffrements du même texte donnent des `iv` et des octets différents ; un octet modifié fait échouer `decryptJson` ; un mauvais mot de passe fait échouer `unwrapDataKey` ; `ITERATIONS >= 600000` ; le résultat chiffré ne contient pas le texte en clair (recherche d'un nom de vin fictif dans la sortie en base64 et en octets).
- [ ] **Step 2: Lancer** `node --test tests/crypto.test.js` ; attendu : échec.
- [ ] **Step 3: Implémenter** les fonctions ci-dessus avec `globalThis.crypto.subtle` (disponible sous Node 24 et dans les navigateurs).
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: chiffrement AES-GCM et dérivation PBKDF2`.

### Task 3: Adaptateur de stockage

**Files:**
- Create: `js/storage.js`, `js/storage-idb.js`
- Test: `tests/storage.test.js`

**Interfaces:**
- Produces :
  - interface `Storage` : `read(): Promise<Record|null>`, `write(record): Promise<void>`, `clear(): Promise<void>` ; l'enregistrement est un objet JSON simple contenant uniquement des octets/base64 chiffrés et des paramètres (jamais de texte de la cave).
  - `createMemoryStorage(): Storage` (`js/storage.js`)
  - `createIdbStorage(): Storage` (`js/storage-idb.js`, base `ma-cave`, un seul objet `vault`) et `requestPersistence(): Promise<boolean>` (appelle `navigator.storage.persist()` si disponible, sinon `false`)

- [ ] **Step 1: Tests** (stockage mémoire seulement ; IndexedDB sera testé à la main, tâche 10) : `read` vide donne `null`, `write` puis `read` redonne une copie égale, `clear` vide, modifier l'objet lu ne change pas l'objet stocké.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter** les deux adaptateurs.
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: adaptateurs de stockage mémoire et IndexedDB`.

### Task 4: Coffre (`js/vault.js`)

**Files:**
- Create: `js/vault.js`
- Test: `tests/vault.test.js`

**Interfaces:**
- Consumes : `crypto.js` (Task 2), `Storage` (Task 3).
- Produces :
  - `class VaultError extends Error` avec `code` parmi `"PASSWORD_TOO_SHORT"`, `"WRONG_PASSWORD"`, `"NO_VAULT"`, `"LOCKED"`, `"CONFLICT"`
  - `createVault(storage, password, initialData): Promise<Vault>` (refuse moins de 8 caractères ; refuse d'écraser un coffre existant)
  - `hasVault(storage): Promise<boolean>`
  - `unlockVault(storage, password): Promise<Vault>`
  - `Vault` : `data` (objet en mémoire), `save(newData): Promise<void>` (réécrit avec un nouvel `iv`, incrémente `revision` ; rejette `CONFLICT` si la révision stockée a changé depuis la lecture), `lock(): void` (efface clé et données ; `data` devient inaccessible, `save` rejette `LOCKED`), `exportRecord(): Record` (l'enregistrement chiffré, pour la sauvegarde)

- [ ] **Step 1: Tests** : création puis déverrouillage avec le bon mot de passe redonne les données ; mot de passe de 7 caractères refusé, de 8 accepté, avec accents et emoji accepté et relu ; mauvais mot de passe rejette `WRONG_PASSWORD` et l'enregistrement stocké reste identique (comparaison profonde avant/après) ; après `lock()`, `vault.data` lève `LOCKED` ; le stockage ne contient pas le nom d'un vin fictif ni le mot de passe (recherche dans la sérialisation JSON de l'enregistrement) ; deux `save` successifs donnent deux `iv` différents ; un `save` sur une révision périmée (second coffre ouvert entre-temps) rejette `CONFLICT`.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter.** Enregistrement : `{format: 1, kdf: {name: "PBKDF2-SHA-256", iterations, salt}, wrappedKey: {iv, data}, payload: {iv, data}, revision}`, octets en base64.
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: coffre chiffré avec verrouillage et contrôle de révision`.

### Task 5: Verrouillage automatique (`js/autolock.js`)

**Files:**
- Create: `js/autolock.js`
- Test: `tests/autolock.test.js`

**Interfaces:**
- Produces : `createAutoLock({ now: () => number, onLock: () => void, limitMs?: number }): { touch(): void, check(): boolean }` ; `limitMs` par défaut `600000`. `touch()` note l'heure de la dernière activité ; `check()` appelle `onLock` et renvoie `true` si `now() - dernièreActivité >= limitMs`, sinon `false`.

- [ ] **Step 1: Tests** avec une horloge simulée : 9 min 59 s sans activité, pas de verrouillage ; 10 min pile, verrouillage ; `touch()` à 9 min repousse l'échéance ; **un saut d'horloge de 2 heures** (veille) verrouille au premier `check()` ; `check()` après verrouillage ne rappelle pas `onLock` deux fois.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter.** On compare des heures (`Date.now`), on ne compte pas des secondes.
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: verrouillage automatique par comparaison d'heures`.

### Task 6: Fiche vin (`js/wine.js`)

**Files:**
- Create: `js/wine.js`
- Test: `tests/wine.test.js`

**Interfaces:**
- Produces :
  - `WINE_TYPES` : `["rouge", "blanc sec", "blanc moelleux", "blanc effervescent", "rosé", "rosé moelleux", "rosé effervescent"]`
  - `newWine(fields): Wine` avec `id` (identifiant aléatoire), `name`, `type`, `country`, `region`, `appellation`, `producer: {name, address}`, `vintage: number | null`, `grapes: string[]`, `drinkFrom: number | null`, `drinkTo: number | null`
  - `validateWine(wine): string[]` (liste de messages en français ; vide si valide)
  - `addWine(data, wine): data` et `updateWine(data, id, changes): data` (renvoient une nouvelle copie, sans modifier l'entrée) ; `listWines(data): Wine[]` triés par nom
  - `emptyData(): {schemaVersion: 1, wines: [], settings: {lastBackupAt: null, lastChangeAt: null}}`

- [ ] **Step 1: Tests** : nom obligatoire ; type hors liste refusé ; un vin **sans millésime** (`vintage: null`) est valide ; `drinkFrom` supérieur à `drinkTo` refusé, bornes égales acceptées ; période absente acceptée ; `updateWine` ne modifie pas l'original ; `addWine` met à jour `lastChangeAt` ; identifiants uniques ; plusieurs cépages conservés dans l'ordre, doublons fusionnés sans tenir compte des accents ni de la casse (« semillon » devient « Sémillon » quand « Sémillon » existe déjà).
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: fiche vin avec validation`.

### Task 7: Sauvegarde et restauration (`js/backup.js`)

**Files:**
- Create: `js/backup.js`
- Test: `tests/backup.test.js`

**Interfaces:**
- Consumes : `Vault.exportRecord()`, `unlockVault`, `Storage`.
- Produces :
  - `backupFileName(date: Date): string` (`cave-AAAA-MM-JJ.json`, jour local)
  - `serializeBackup(record): string` (JSON ; seul champ en clair non chiffré hors paramètres : `format`)
  - `parseBackup(text): Record` (rejette JSON invalide, format inconnu, champs manquants avec un message en français)
  - `restoreBackup(storage, text, password): Promise<Vault>` : déchiffre **d'abord** avec le mot de passe de la sauvegarde ; écrit dans le stockage seulement si le déchiffrement réussit ; en cas d'échec, l'ancien contenu est inchangé
  - `needsBackupReminder(data, now: number): boolean` (vrai si `lastChangeAt` existe, est postérieur à `lastBackupAt` (ou celui-ci est `null`) et que la dernière sauvegarde remonte à 7 jours ou plus, ou qu'il n'y en a jamais eu depuis la première modification de plus de 7 jours)

- [ ] **Step 1: Tests** : aller-retour `exportRecord` → `serializeBackup` → `restoreBackup` redonne les mêmes vins ; le fichier ne contient aucun nom de vin fictif ; mauvais mot de passe : cave actuelle inchangée (comparaison profonde) ; texte tronqué, JSON invalide, `format: 99` : messages distincts, cave inchangée ; `backupFileName(new Date(2026, 11, 28))` vaut `cave-2026-12-28.json` ; rappel : faux à 6 jours 23 h, vrai à 7 jours, faux sans modification depuis la dernière sauvegarde.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Lancer** ; attendu : PASS.
- [ ] **Step 5: Commit** `feat: sauvegarde chiffrée, restauration sûre et rappel à 7 jours`.

### Task 8: Interface : mot de passe, verrouillage, liste et fiche

**Files:**
- Create: `js/ui/app.js`, `js/ui/screens.js`, `js/ui/platform.js`, `css/screens.css`
- Modify: `js/main.js`, `index.html`
- Test: `tests/platform.test.js`

**Interfaces:**
- Consumes : tâches 2 à 7.
- Produces : `detectPlatform(userAgent: string): "ios" | "android" | "other"` (`js/ui/platform.js`) ; `data-platform` posé sur `<body>` pour adapter l'apparence (rayons, titre centré ou à gauche, barre du bas), jamais le comportement.
- Écrans (style des maquettes) : création du mot de passe (saisie en double, compteur « 8 caractères minimum », conseil « phrase plus longue conseillée », case « Je sais qu'il ne peut pas être récupéré ») ; déverrouillage (message neutre après erreur) ; liste des vins (vide : invitation à créer une fiche) ; fiche (nom, type en pastilles, pays, région, appellation, producteur et adresse, millésime avec « Sans millésime », cépages, période de/à) ; bouton Verrouiller ; version de l'appli en bas.
- Règles : aucune donnée de la cave dans l'URL, le titre de la page ou `localStorage` ; au verrouillage, vider le DOM des écrans de la cave ; toute activité (touche, clic, défilement) appelle `touch()` et `visibilitychange`/`focus` appellent `check()`.

- [ ] **Step 1: Test** de `detectPlatform` avec des chaînes d'agents utilisateur d'iPhone, d'iPad récent, d'Android et d'ordinateur.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter** `platform.js`, puis l'application et les écrans avec `createElement` et `textContent` seulement (jamais `innerHTML` avec des données saisies).
- [ ] **Step 4: Lancer** `npm test` ; attendu : PASS. Lancer `node tools/serve.mjs` (tâche 1), ouvrir `http://localhost:8080` et vérifier à la main le parcours complet dans un navigateur de bureau en mode « appareil mobile ».
- [ ] **Step 5: Commit** `feat: interface de l'étape 1 (mot de passe, verrouillage, fiches)`.

### Task 9: Écran de sauvegarde, hors connexion, icônes et serveur local

**Files:**
- Create: `js/ui/backup-screen.js`, `sw.js`, `assets/icons/icon-192.png`, `assets/icons/icon-512.png`, `tools/make-icons.mjs`, `tests/sw.test.js`
- Modify: `js/ui/app.js`, `manifest.webmanifest`

**Interfaces:**
- Produces : `shareBackup(fileName, text): Promise<"shared"|"downloaded"|"cancelled">` : utilise `navigator.share({files})` si `navigator.canShare({files})`, sinon téléchargement par lien temporaire (`blob:`, autorisé par la CSP) ; un partage annulé n'est pas une erreur ; la date de dernière sauvegarde n'est mise à jour qu'après `"shared"` ou `"downloaded"`.
- `sw.js` : met en cache la liste exacte des fichiers de l'appli (versionnée par `VERSION`), répond en priorité depuis le cache, ne fait aucune requête externe, supprime les anciens caches à l'activation.
- `tools/make-icons.mjs` : génère les deux icônes PNG sans dépendance.

- [ ] **Step 1: Test `tests/sw.test.js`** : la liste des fichiers du service worker contient chaque fichier réellement chargé par `index.html` (analyse du HTML et des `import` relatifs) et aucun fichier inexistant.
- [ ] **Step 2: Lancer** ; attendu : échec.
- [ ] **Step 3: Implémenter** `sw.js`, l'écran de sauvegarde (bouton « Sauvegarder », bouton « Restaurer » avec choix du fichier et mot de passe de la sauvegarde, confirmation avant tout remplacement, rappel de 7 jours en bandeau à l'ouverture), les icônes (bordeaux, simples, générées par un script `tools/make-icons.mjs` sans dépendance ou dessinées à la main en PNG), l'enregistrement du service worker et `requestPersistence()` après la création du coffre.
- [ ] **Step 4: Lancer** `npm test` ; attendu : PASS. Vérifier à la main sur `localhost` : l'appli se recharge hors connexion (outils de développement, « Hors connexion »), et l'onglet Réseau n'affiche aucune requête vers un autre domaine.
- [ ] **Step 5: Commit** `feat: sauvegarde dans l'interface, mode hors connexion, icônes`.

### Task 10: README, recette et arrêt pour l'utilisateur

**Files:**
- Modify: `README.md`
- Create: `docs/recette-etape-1.md`

- [ ] **Step 1: README en français** : à quoi sert l'appli ; lancer en local (`node tools/serve.mjs`) ; lancer les tests (`npm test`) ; où ne **jamais** mettre ses vraies sauvegardes ; rappel qu'il n'y a aucune récupération de mot de passe ; installation sur iPhone (Safari, Partager, « Sur l'écran d'accueil ») et sur Android (Chrome, « Installer l'application ») ; toujours ouvrir l'appli par son icône.
- [ ] **Step 2: `docs/recette-etape-1.md`** : la liste de recette de l'étape 1 à cocher, formulée simplement : mode avion (l'appli s'ouvre et permet d'ajouter un vin) ; mauvais mot de passe (rien ne s'ouvre, rien n'est perdu) ; après 10 minutes sans toucher l'appli, le mot de passe est redemandé, y compris après être passé en arrière-plan ; sauvegarde, puis restauration sur une cave vide, mêmes fiches ; la sauvegarde ouverte dans un éditeur de texte ne montre aucun nom de vin ; un vin sans millésime s'enregistre ; aucune requête vers un autre domaine.
- [ ] **Step 3: Vérification complète** : `npm test` entièrement vert ; relire `index.html` pour la CSP ; `git log` propre.
- [ ] **Step 4: Commit** `docs: README et recette de l'étape 1`.
- [ ] **Step 5: ARRÊT.** Dire à l'utilisateur : l'étape 1 est prête et testée sur ordinateur. Pour la tester sur son iPhone et son Android, il faut une adresse HTTPS. **Demander son accord** pour une mise en ligne d'essai sur GitHub Pages (données fictives seulement, compte réservé à l'appli, double authentification activée avant). Ne rien mettre en ligne tant qu'il n'a pas dit oui.

## Auto-relecture

- **Couverture du cahier (étape 1 de la section 8) :** mot de passe (S01, tâches 4 et 8), verrouillage manuel et automatique (S02, tâches 4, 5 et 8), une fiche (C02, tâche 6 et 8), sauvegarde et restauration (S04, tâches 7 et 9), rappel à 7 jours (S05, tâches 7 et 9), hors connexion et manifeste (section 3, tâche 9), version affichée (section 7, tâches 1 et 8). Reportés à l'étape 2 : changement de mot de passe (S03), caves, entrées, sorties, transferts, recherche, statuts, dégustations, export IA.
- **Tests de recette du cahier couverts ici :** mode avion ; aucun nom en clair ; mauvais mot de passe sans dégât ; mot de passe redemandé après 10 minutes ; sauvegarde restaurée à l'identique (pour les fiches) ; aucune requête externe ; vin sans millésime. Les autres relèvent de l'étape 2.
- **Cohérence des noms :** `Vault`, `Storage`, `Record`, `exportRecord`, `restoreBackup`, `createAutoLock`, `newWine`, `emptyData` sont définis une seule fois et réutilisés avec les mêmes signatures.
- **Choix à confirmer par l'utilisateur :** polices des maquettes non embarquées à l'étape 1 (pile système) ; mise en ligne d'essai en fin d'étape.
