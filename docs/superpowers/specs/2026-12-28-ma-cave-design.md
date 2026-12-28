# Ma cave : conception de la construction (28 décembre 2026)

Ce document décrit comment construire l'application. Le « quoi » reste dans `cahier-des-charges-ma-cave.md` (v0.4), qui fait foi. Les maquettes interactives (iPhone et Android) sont la référence visuelle.

## Intention

Gérer sa cave à vin à partir de son historique Vivino, avec des données chiffrées sur l'appareil, sans serveur ni compte. Application web installable (PWA), en français, qui fonctionne hors connexion, sur iPhone **et** Android dès le départ.

## Objectifs

- Respecter à la lettre la section 5 (sécurité) du cahier : elle n'est pas négociable.
- Livrer par étapes testables sur de vrais téléphones, dans l'ordre de la section 8.
- Reprendre l'apparence des maquettes (couleurs, titres, barre du bas à trois onglets) dès la première étape.

## Hors objectifs

- Aucun serveur, compte, mesure d'audience, IA appelée par l'appli, scan d'étiquette, synchronisation, notification.
- Aucune mise en ligne sans accord explicite de l'utilisateur.

## Contre-objectifs (échec même si « ça marche »)

- Un nom de vin ou une donnée de cave lisible en clair dans le stockage ou une sauvegarde.
- Une requête vers un autre domaine.
- Les données personnelles (export Vivino, sauvegardes) dans le dossier du projet ou dans nos échanges. Données fictives uniquement.

## Contraintes

- HTML, CSS et JavaScript simples, sans framework, sans script, police ni ressource tierce. Polices embarquées dans le projet.
- Politique de sécurité du contenu : `default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; form-action 'none'`. Donc pas de script ni de style en ligne.
- Chiffrement : AES-256-GCM, clé aléatoire chiffrée par une clé dérivée du mot de passe (PBKDF2-SHA-256, sel aléatoire, 600 000 itérations minimum), vecteur d'initialisation neuf à chaque écriture. Le mot de passe n'est jamais enregistré. Aucune récupération si oublié.
- Hors connexion via service worker. Stockage IndexedDB chiffré, avec demande de stockage persistant.
- Verrouillage manuel et après 10 minutes d'inactivité, y compris en arrière-plan.
- Interface en français ; version de l'appli affichée.

## Approches envisagées

| Approche | Avantage | Inconvénient |
|---|---|---|
| **A. Cœur sécurisé d'abord (choisie par l'utilisateur)** | Le plus risqué est fait et testé en premier ; pas de travail refait | Premier écran sobre |
| B. Habillage d'abord, chiffrement ensuite | Résultat visible vite | Travail refait au branchement du stockage ; fausse impression d'avancement |

Choix : **A**, parce que la sécurité conditionne tout le reste.

## Iphone et Android

- Même code pour les deux. Installation : Safari (« Sur l'écran d'accueil ») sur iPhone, Chrome (« Installer l'application ») sur Android.
- Sauvegarde : fichier `cave-AAAA-MM-JJ.json` chiffré, envoyé par la feuille de partage du téléphone quand elle accepte un fichier, sinon téléchargement simple. Même fichier sur les deux plateformes.
- Les différences d'apparence des maquettes (retour, titres, barre du bas) sont gérées par une détection de plateforme dans l'interface seulement, jamais dans les données.

## Étapes de construction

Chaque étape finit par un arrêt pour que l'utilisateur teste.

1. **Prototype chiffré** : création du mot de passe (8 caractères minimum), déverrouillage, verrouillage manuel et automatique, une fiche vin (créer, lire, modifier), sauvegarde et restauration, rappel de sauvegarde à 7 jours, service worker, manifeste, icône, README en français. Écrans au style des maquettes.
2. **Fin de la V1** : caves, entrées, sorties (annulation, stock jamais négatif), transferts, rangement par casier, recherche et filtres, statuts de dégustation, dégustations (dont hors cave), export pour l'IA, changement de mot de passe.
3. **Import Vivino** : dès que les en-têtes du CSV sont connus (point « à confirmer »).
4. **V2** : photo, envies, statistiques et carte, profil de goût, référentiel, du plat au vin. Les maquettes les montrent déjà ; leur place dans la construction reste en V2 comme dans le cahier, sauf avis contraire.

## Structure prévue du projet

```
Wine Cellar/
  index.html, manifest.webmanifest, sw.js, README.md
  css/        styles (aucun style en ligne)
  js/         crypto, stockage, état de l'appli, écrans, sauvegarde
  assets/     icônes, polices embarquées
  tests/      tests de la logique (chiffrement, stock, statuts, export IA)
  docs/superpowers/specs/   ce document
```

## Vérifications

- Tests automatiques de la logique : chiffrement et déchiffrement, mauvais mot de passe sans dégât, stock (entrées, sorties, annulations, transferts), statuts de dégustation, filtrage du texte d'export IA.
- Tests manuels sur téléphone : la liste de la section 8 du cahier, à chaque étape concernée.

## Décisions de l'utilisateur

- iPhone et Android dès le départ.
- Ordre A (cœur sécurisé d'abord).
- Dossier de travail : `G:\Mon Drive\IA\Wine Cellar` (dossier Google Drive).
- Hébergement GitHub Pages inchangé (section 3 du cahier), mais **rien n'est mis en ligne sans accord**. Construction en local jusque-là.

## Mes choix (à corriger si besoin)

- Le dossier est synchronisé par Google Drive : tout ce qui y est écrit part sur Drive. Je n'y mets que du code et des données fictives. Les sauvegardes réelles ne doivent jamais y être déposées.
- Les tests de la logique utilisent Node.js seulement comme outil de développement, jamais dans l'appli livrée.
- Dépôt git local créé pour suivre les changements, sans aucun envoi vers GitHub tant que vous ne l'avez pas dit.

## Laissé au constructeur

- Détails d'interface de l'étape 1 qui ne figurent pas dans les maquettes (par exemple l'écran de création du mot de passe, absent des maquettes).
- Découpage fin des fichiers JavaScript.
