# Mise en ligne d'essai (GitHub Pages), pour tester sur un vrai téléphone

**Pourquoi :** l'installation sur l'écran d'accueil et le mode hors connexion ne marchent que depuis une adresse en `https`, pas depuis `localhost`. Les données de la cave restent chiffrées sur le téléphone : rien de personnel n'est envoyé sur GitHub, seulement le code de l'appli.

**Ce qui part en ligne :** le code, les polices, les icônes, la recette et le modèle Excel (exemples fictifs). Le `.gitignore` exclut déjà les fichiers `.csv`, `.zip`, `cave-*.json` (sauvegardes) et `vivino*`. Les commits portent une identité fictive (`local@ma-cave.invalid`).

**Ce que ça expose :** un dépôt public est lisible par tout le monde. GitHub Pages est gratuit pour un dépôt public ; un dépôt privé demande un abonnement payant.

## À faire vous-même (je ne peux ni créer un compte, ni saisir un mot de passe)

1. **Compte GitHub dédié à l'appli** sur https://github.com/signup, avec une adresse email de votre choix, puis la **double authentification** (Settings, Password and authentication).
2. **Nouveau dépôt vide** : https://github.com/new, nom `ma-cave`, **Public**, et **ne cochez aucune** des cases « Add a README », « .gitignore » ou « license ».
3. **Dites-moi** le nom du compte et du dépôt (par exemple `compte/ma-cave`). Je vérifie la liste des fichiers avec vous, puis j'attends votre « oui » explicite avant l'envoi.

## L'envoi du code (après votre « oui »)

Dans un terminal PowerShell, depuis le dossier du projet. Remplacez `COMPTE` par le nom du compte GitHub.

```powershell
cd "G:\Mon Drive\IA\Wine Cellar"
```

```powershell
git remote add origin https://github.com/COMPTE/ma-cave.git
```

```powershell
git branch -M main
```

```powershell
git push -u origin main
```

Au `git push`, Windows ouvre une fenêtre de connexion GitHub (Git Credential Manager) : connectez-vous avec le compte dédié et validez la double authentification. Si aucune fenêtre ne s'ouvre, créez un jeton : GitHub, Settings, Developer settings, Personal access tokens, « Tokens (classic) », case `repo`, puis collez-le comme mot de passe. **Ne me le donnez pas.**

## Activer la page

Sur GitHub, dans le dépôt : **Settings, Pages, Build and deployment, Source : Deploy from a branch, Branch : `main`, dossier `/ (root)`, Save.** Au bout d'une à deux minutes, l'adresse apparaît en haut de la page :

`https://COMPTE.github.io/ma-cave/`

## Test sur le téléphone

- [ ] Ouvrir l'adresse en https, créer un mot de passe **d'essai** (pas celui de la vraie cave).
- [ ] **iPhone (Safari) :** Partager, « Sur l'écran d'accueil ». **Android (Chrome) :** menu, « Installer l'application ».
- [ ] Ouvrir l'appli depuis l'icône : elle s'affiche sans barre d'adresse.
- [ ] Mode avion : l'appli s'ouvre et fonctionne.
- [ ] Mettre en veille plus de 10 minutes : l'appli est verrouillée au retour.
- [ ] Faire une sauvegarde, puis « Partager » vers Drive (comportement sur iPhone encore « à confirmer »).
- [ ] Prendre une photo d'un vin et d'un spiritueux : elle est réduite et s'affiche sur la fiche.
- [ ] Bouton Retour du téléphone (Android) : il remonte d'un écran à la fois.

## Mettre à jour plus tard

À chaque nouvelle version : `git push`. La page se met à jour seule ; sur le téléphone, fermez puis rouvrez l'appli pour charger la version (le numéro s'affiche en bas de l'accueil).

## Revenir en arrière

Supprimer le dépôt sur GitHub (Settings, tout en bas, « Delete this repository ») retire l'appli en ligne ; les données du téléphone ne sont pas touchées.
