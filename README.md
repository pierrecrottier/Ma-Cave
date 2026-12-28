# Ma cave

Application de gestion de cave à vin, pour iPhone et Android. Elle fonctionne dans le navigateur, hors connexion, sans compte ni serveur. Vos données sont chiffrées sur votre appareil : le mot de passe est la seule clé.

**État : version complète en local (0.2.0).** Tous les écrans des maquettes sont construits, V1 et V2 ensemble : accueil, ma cave (recherche, filtres, tri, regroupement par région), fiche du vin, entrées avec répartition sur plusieurs casiers, sorties et transferts, dégustations (dans la cave ou hors cave), photo, export pour l'IA, plusieurs caves, envies, statistiques et carte, profil de goût, référentiel, du plat au vin, import CSV, sauvegarde et restauration, changement de mot de passe. Rien n'est en ligne : tout se teste sur l'ordinateur.

Le cahier des charges (`cahier-des-charges-ma-cave.md`) fait foi. Le plan de construction est dans `docs/superpowers/`.

## À lire en premier

- **Aucune récupération du mot de passe.** Si vous l'oubliez, vos données sont perdues. Une phrase longue est plus sûre qu'un mot court.
- **Ne mettez jamais vos vraies sauvegardes ni votre export Vivino dans ce dossier.** Ce dossier est synchronisé sur Google Drive, et il ne doit contenir que du code et des données fictives. Le fichier `.gitignore` bloque ces fichiers côté git, mais pas côté Drive.
- **Rien n'est mis en ligne sans votre accord.**

## Essayer sur l'ordinateur

Il faut Node.js (version 20 ou plus récente). Dans ce dossier :

```powershell
node tools/serve.mjs
```

Puis ouvrez <http://localhost:8080> dans votre navigateur. Pour arrêter, appuyez sur Ctrl+C dans la fenêtre.

## Lancer les tests

```powershell
npm test
```

Les tests vérifient le chiffrement, le coffre, le verrouillage, les fiches, la sauvegarde, la politique de sécurité de la page et la liste des fichiers du mode hors connexion. Ils n'utilisent que des données fictives.

## Installer sur le téléphone

L'appli ne s'installe que depuis une adresse sécurisée (HTTPS). Cette adresse n'existe pas encore : la mise en ligne d'essai viendra après votre accord.

- **iPhone :** ouvrez l'adresse dans Safari, touchez Partager, puis « Sur l'écran d'accueil ».
- **Android :** ouvrez l'adresse dans Chrome, puis menu, « Installer l'application ».

Ouvrez ensuite toujours l'appli par son icône : son stockage est distinct de celui du navigateur.

## Sauvegarder

Dans l'appli : « Sauvegarde et restauration », puis « Sauvegarder maintenant ». Le fichier `cave-AAAA-MM-JJ.json` est chiffré. Choisissez où l'envoyer (Fichiers, Google Drive…). Si votre téléphone ne propose pas le partage, le fichier est simplement téléchargé. Refaites une sauvegarde après chaque série de saisies et après un changement de mot de passe. Un rappel s'affiche si des modifications ne sont pas sauvegardées depuis 7 jours.

Pour restaurer, il faut le fichier et le mot de passe qui était en vigueur à la sauvegarde. La cave actuelle n'est remplacée qu'une fois la sauvegarde déchiffrée.

## Reprise de Vivino (étape 3)

Sur vivino.com : Settings, Account Management, lancer l'export. Décompressez le zip et importez le CSV dans l'appli une fois l'import disponible. Contrôlez le nombre de bouteilles, faites une sauvegarde, puis supprimez le zip et les CSV.

## Pour les curieux

- Chiffrement : AES-256-GCM, clé aléatoire protégée par le mot de passe (PBKDF2-SHA-256, 600 000 itérations).
- Verrouillage : manuel, ou après 10 minutes sans toucher l'appli, y compris après un passage en arrière-plan.
- Aucune requête vers un autre domaine : la politique de sécurité de la page l'interdit.
