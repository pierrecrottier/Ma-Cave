# Recette de la version complète (0.3.26)

À faire sur l'ordinateur avec des données fictives (`node tools/serve.mjs`, puis http://localhost:8080). Pour repartir de zéro : F12, onglet Application, « Effacer les données du site ». La version affichée en bas de l'accueil doit être 0.3.26.

Pour tester sur la taille d'un téléphone : F12, puis l'icône « appareil mobile ». Essayer 375 × 667 (iPhone SE) et 360 × 740 (Android).

## Démarrage et sécurité

- [ ] Créer un mot de passe, verrouiller, déverrouiller. Un mauvais mot de passe ne détruit rien.
- [ ] Hors connexion (F12, Réseau, « Hors connexion ») : l'appli s'ouvre et fonctionne.

## Ajouter à ma cave

- [ ] Ajouter un vin : recherche de doublon, fiche (plusieurs cépages, liste qui s'enrichit, millésime « NM » accepté), entrée (quantité, contenance préréglée ou libre, achat ou offert), rangement.
- [ ] **Vins mutés** : les types « rouge muté » et « blanc muté » existent dans la fiche (après « rouge » et « blanc moelleux »), dans les filtres et l'import CSV (« rouge muté », « blanc muté », « vin doux naturel blanc », « fortified »…) ; la liste de types du modèle Excel les propose aussi.
- [ ] **Carte mosaïque** : la couleur de chaque case s'intensifie avec son nombre de bouteilles (5 niveaux, la case la plus fournie est la plus foncée). Aucun texte explicatif au-dessus.
- [ ] **Répartition par région et Mes goûts par région** : même règle que le filtre et la carte (un vin sans région mais d'une appellation connue est rangé dans sa région). Une phrase sous la liste le rappelle.
- [ ] **Hiérarchie des lieux** : un lieu peut être contenu dans un autre (Corbières dans Languedoc-Roussillon, Pauillac dans Bordeaux, Pommard dans Bourgogne). Dans Ma cave, le filtre Région « Languedoc-Roussillon » montre aussi un vin de Corbières sans région. La liste du filtre propose aussi les régions parentes. Dans une fiche, choisir une appellation connue remplit la région si elle est vide, sans écraser une région déjà saisie. Une région saisie à la main fait foi sur l'appellation.
- [ ] **Carte** : onglet Carte de « Stats et carte » sans texte explicatif au-dessus de la carte. Les idées de carte (relief, épurée, coupe, mosaïque) sont dans `docs/maquettes/maquettes-carte.html`, à ouvrir depuis le serveur local.
- [ ] **Spiritueux, régions et pays** : en choisissant « Spiritueux » dans une fiche, les suggestions de région (Highlands, Speyside, Cognac, Pays d'Auge, Jalisco…) et de pays (Écosse, Irlande, Japon, Mexique…) remplacent celles des vins ; en revenant sur « Vin », les listes de vins reviennent. La saisie reste libre.
- [ ] **Import du modèle Excel** : `docs/modele-import-cave.xlsx` (feuille « Ma cave ») exporté en CSV : 22 colonnes reconnues (dont Hors cave, Sans millésime, Adresse du producteur, Prix unitaire, Devise), 4 lignes fictives importées (vin en stock avec prix, vin hors cave, NM, whisky). Colonne « Hors cave » : « Oui » = hors cave (quantité ignorée), vide ou « Non » = la quantité décide ; l'ancienne colonne « Ma cave / Hors cave » est toujours lue. Prix et devise vont sur l'entrée des bouteilles importées (euro par défaut) ; un prix sur une ligne sans bouteille est signalé dans l'aperçu, pas importé. Les entiers écrits « 2019.0 » sont acceptés.
- [ ] **Prix et devise** : à l'étape « Entrée » d'une nouvelle fiche, saisir un prix unitaire et choisir la devise (euro par défaut ; franc suisse, dollar, livre…). Achat ou offert : le prix est facultatif. La fiche et la confirmation l'écrivent avec sa devise (« 24,50 CHF l'unité ») ; la fois suivante, la dernière devise utilisée est proposée. Le prix reste absent de l'export pour l'IA.
- [ ] Ajouter un spiritueux (catégorie Spiritueux) : genre (gin, whisky…), âge, pas de cépages ni de période à boire, 70 cl proposé par défaut.
- [ ] Répartir 6 bouteilles sur 2 casiers : le total « 6 sur 6 placées » doit être atteint pour valider.

## Ma cave, fiche, notes

- [ ] **Filtre Millésime libre** (Ma cave, Filtres) : taper une année de début et/ou de fin (une seule borne suffit), ou glisser les deux curseurs ; le nombre de vins du bouton « Voir N articles » change en direct ; « Sans millésime » s'ajoute à la plage ; « Tous les millésimes » efface. Un clic sur une tranche des statistiques ouvre Ma cave avec la plage correspondante.
- [ ] Ma cave : onglets Tous / Vins / Spiritueux, recherche texte, bouton Filtres (compteur ; pas de Cépage ni de Période pour les spiritueux), bouton Trier, regroupement par région.
- [ ] **Ma cave ne liste que des produits avec au moins une bouteille.** Le filtre n'a plus de choix « Afficher » ; pour ne voir qu'une cave, utiliser « Cave » (avec plusieurs caves). Sortir la dernière bouteille d'un produit : il quitte Ma cave, il reste dans « Nouvelle notation » (section « Autres fiches ») et dans « Ajouter un vin » (recherche de doublon) ; sa fiche est atteignable depuis « Nouvelle notation » (Voir la fiche). Y ajouter une bouteille le fait revenir dans Ma cave.
- [ ] Fiche : bouteilles par emplacement, historique des entrées (prix, lieu), photo (le titre dit « spiritueux » pour un spiritueux).
- [ ] Fiche : le bouton du bas dit « J'ai dégusté ce vin » ou « ce spiritueux » selon la catégorie.
- [ ] Sortir une bouteille, annuler la sortie ; transférer vers un autre casier ou une autre cave.
- [ ] Nouvelle notation (bouton de l'accueil) : un vin de la cave (avec sortie d'une bouteille) et un produit hors cave. Modifier et supprimer une note.
- [ ] **Supprimer une fiche** (Modifier la fiche, tout en bas) : la fenêtre annonce ce qui sera effacé (bouteilles, notes, historique) ; « Annuler » ne change rien ; « Supprimer la fiche » retire le vin de Ma cave.

## Modifications de la version 0.3.26

- [ ] **Carte par niveaux** : Monde (tous les pays au même rang, le plus fourni d'abord), un pays, une région, une appellation, puis ses vins. Un appui sur une case zoome ; « Retour » ou le chemin en haut (Monde › France › Bordeaux) dézoome. Une vue ne montre jamais des régions et des appellations ensemble. Le compte des bouteilles de l'endroit affiché est dans son encadré, séparé du découpage (« Par pays », « Par région », « Par appellation », « Les vins »).
- [ ] **Vins sous la carte** : sous la carte d'un pays, tous ses vins rangés par région ; sous celle d'une région, tous ses vins rangés par appellation ; sur une appellation, ses vins. Au niveau Monde, seulement les cases.
- [ ] **Vins incomplets** : « Sans région » et « Sans appellation » ont leur case, en dernier. Une région sans aucune appellation ouvre directement la liste de ses vins.

## Modifications de la version 0.3.25

- [ ] **Référentiel corrigé** : listes des pays, régions, appellations et cépages remplacées par celles de l'utilisateur ; les accords mets-vins déjà rédigés sont gardés. Les valeurs nouvelles n'ont pas encore d'accord (« Aucun accord renseigné »).
- [ ] **Carte** : une case « Languedoc-Roussillon », plus de case Médoc ; les lieux étrangers ne s'affichent que s'ils ont des bouteilles.
- [ ] **Apostrophes** : « Crémant d’Alsace » et « Crémant d'Alsace » sont le même nom.

## Modifications de la version 0.3.24

- [ ] **Corriger tous les champs d'une entrée** : dans l'historique des entrées, « Modifier » propose la contenance, la quantité, la cave, le casier et la rangée (avec ajout ou retrait d'un casier), la date, l'origine (achat ou offert), le prix et la devise, le lieu et la date d'achat ou « offert par ». La contenance vaut pour toute l'entrée. Une quantité plus petite que le nombre de bouteilles déjà sorties ou transférées est refusée avec une explication. Changer le casier ne déplace pas les bouteilles déjà transférées.
- [ ] **Champs de date sur iPhone** : dans « Modifier l'entrée », Nouvelle entrée, Sortir, Transférer et les dégustations, le champ de date a la même largeur et la même hauteur que les autres champs, sans dépasser à droite.

## Modifications de la version 0.3.23

- [ ] **Note au dixième** : sur la jauge d'une dégustation, la glissière avance de 0,1 en 0,1 (on peut noter 3,9) ; les boutons − et + de part et d'autre affinent d'un dixième. La note s'affiche « 3,9 sur 5 » dans la fiche et dans les listes. À l'import, une note comme 3,94 est arrondie à 3,9.

## Modifications de la version 0.3.22

- [ ] **Fiche modifiable sur place** : bouton « Modifier » dans le bloc Informations (et le crayon en haut). Les champs s'ouvrent dans la fiche, « Enregistrer » ou « Annuler » reviennent à la fiche. « Supprimer cette fiche » est tout en bas du formulaire.
- [ ] **Corriger une entrée** : bouton « Modifier » sur chaque ligne de l'historique des entrées (date, prix et devise, lieu et date d'achat, ou « offert par »). Le stock ne change pas.
- [ ] **Quantité saisissable** : dans Nouvelle entrée, Rangement, Sortir et Transférer, on peut taper le nombre au clavier en plus de − et +. Un nombre trop grand est ramené au maximum.
- [ ] **Spiritueux sans millésime** : la case « Sans millésime » est proposée aussi pour un spiritueux.
- [ ] **Nouvelle notation** : deux choix, « De ma cave » (une barre de recherche apparaît ; aucune liste tant que rien n'est tapé) et « Hors cave ».
- [ ] **Casier facultatif** : on peut enregistrer une entrée sans casier ; les bouteilles vont dans « À ranger ». La liste des vins déjà présents dans le casier n'apparaît plus.
- [ ] **Filtres** : Type, Région, Appellation, Cépage, Casier… : un critère de plus de 8 valeurs est une ligne résumée (« Cépage · Tous ») qui ouvre une liste avec recherche, cases à cocher et nombre de vins. « Réinitialiser » applique tout de suite et ferme la feuille. Le filtre Appellation inclut les appellations contenues (Saint-Émilion → Saint-Émilion Grand Cru).
- [ ] **Référentiel modifiable** (Accueil, Référentiel) : cinq onglets Cépages, Appellations, Lieux (pays, régions, sous-régions rangés par pays), Types de vin, Spiritueux. Ajouter, Renommer (les fiches suivent), Supprimer. Un élément utilisé par des fiches ne se supprime pas : le renommer avec le nom d'un autre les fusionne. Changer le pays d'une région, le lieu qui contient une région ou une appellation (les boucles sont refusées). Les ajouts apparaissent dans les fiches, les filtres et la carte.

## Navigation

- [ ] **Bouton Retour du téléphone ou du navigateur** : depuis une fiche puis un formulaire, chaque appui remonte d'un écran. Une feuille ouverte (Filtres, Trier) se ferme sans changer d'écran. À l'accueil, il ne se passe rien.
- [ ] Changer d'onglet (Accueil, Ma cave, Mes notations) puis appuyer sur Retour : pas d'écran « fantôme ».

## Accueil et explorer

- [ ] Accueil : tuiles Mes envies, Mes goûts, Stats et carte, Du plat au vin ; fenêtre « Pensez à sauvegarder » après 7 jours de modifications non sauvegardées.
- [ ] Mes envies, Stats et carte (la carte suit le référentiel), Mes goûts (clic vers Ma cave), Du plat au vin.
- [ ] Réglages : Mes caves, Référentiel (voir la section dédiée plus bas), Importer un fichier CSV, Sauvegarde et restauration, Changer le mot de passe.
- [ ] Export pour l'IA : le texte ne contient ni prix, ni cave, ni casier, ni adresse, ni lieu d'achat, ni donateur.
- [ ] Mes caves : ajouter, renommer, supprimer une cave vide.

## Import, sauvegarde

- [ ] Importer le modèle `docs/modele-import-cave.xlsx` (enregistré en CSV, séparateur point-virgule) : aperçu, colonne Statut (Ma cave / Hors cave), Contenance, lignes rejetées.
- [ ] **Même vin sur plusieurs lignes** du fichier : une seule fiche, les bouteilles et les notes s'additionnent (message « Même vin que la ligne … »).
- [ ] **Vin déjà dans l'appli** : réimporter le même fichier. Par défaut les lignes sont ignorées ; en cochant « Ajouter ces bouteilles et ces notes aux fiches existantes », le bouton devient « Compléter N fiches » et le stock augmente.
- [ ] Le nom du fichier choisi s'affiche en entier, sous le bouton « Choisir un fichier » (import CSV et restauration).
- [ ] Sauvegarde, puis restauration du fichier. Changement de mot de passe, puis nouvelle sauvegarde.

## Petits écrans

- [ ] À 320 px de large : pas de défilement horizontal ; la barre de recherche de Ma cave reste lisible (le bouton Filtres ne garde que son icône).

Non vérifiable sur ordinateur : installation sur l'écran d'accueil, verrouillage après mise en veille, feuille de partage vers Drive, rendu tactile.
