# Bestiaire Cardenveil NG

La collection provient de `Cardenveil_bestiaire_NG.zip`. Le fichier `creatures.json` reprend
le tableau des 289 fiches natives de `bestiaire_cardenveil_ng.json`. Les 19 identifiants
de `composants.json` distinguent les composants des 270 profils autonomes.
Les quatre références identiques aux créations existantes, les archives et les deux
éléments environnementaux ne constituent pas des combattants supplémentaires.

## Catalogue publié

`catalogue.json` est le catalogue validé par le MJ : 225 créatures gardées et 64 retraits. `load_ng`
l'applique à chaque génération, sans modifier `creatures.json` :

- noms et rangs validés remplacent ceux d'origine. L'ancien nom reste cherchable dans le bestiaire ;
- 28 fiches fusionnées deviennent un trait optionnel « Variante — … » de leur cible. `variantes.json`
  choisit les traits et capacités repris, recalculés au rang de la cible, avec leurs armes ;
- 13 modules de rencontre gardent leur page et restent jouables, mais hors du catalogue par défaut ;
- 23 archives ne sont plus publiées. `web/public/_redirects` renvoie les anciennes adresses.

## Équilibrage

`equilibre.json` contient les valeurs publiées des 225 créatures et des 28 variantes. Il est généré :

    python web/bestiaire/ng/equilibrer.py

Le script repart toujours de `creatures.json` et applique `equilibrage.json`, le seul fichier à modifier :

- `bareme` : par rang, équivalent PJ (× 200 PV et 20d6 par round), niveaux, ressources, Pioche, ruptures, Parade
  et budget en d6 d'une Action, d'une Bonus Action et d'une Réaction (Réactions comptées à 50 %) ;
- `variation` : jusqu'à ±25 % de PV par créature, compensés par les dégâts ;
- `codes`, `controleLourd`, `assauts`, `manoeuvres` : classements N/R décidés à la main ;
- `textes`, `traits`, `totems` : reformulations ; `{DB}`, `{VB}`, `{SOIN}` et `{PV}` sont remplacés par la valeur calculée ;
- `protections`, `regenerationParRound`, `degatsPassifs` : ce qui est déduit des PV ou du budget offensif.

Le détail par capacité (cible et valeur réelle en d6) est dans `abstract.ecartsCapacites`, visible dans le panneau MJ.
Les 13 modules de rencontre gardent leurs valeurs d'origine. Les fiches dont le rang a changé l'indiquent sur leur page.
`composants.json` est l'ancien classement des composants, gardé pour mémoire et non utilisé.

## Affichage

Le champ `portrait` est vide dans les sources. Le fichier `portraits.json` associe chaque
identifiant source à une icône choisie selon la créature, son rôle, son arme ou ses pouvoirs.
Le fichier PNG correspondant est dans `web/public/bestiaire-assets/ng/`.
Les variantes d'une même famille peuvent partager un pictogramme.

Les icônes proviennent de [Game-icons.net](https://game-icons.net/). Les noms de fichiers
commencent par l'identifiant de l'auteur, suivi de deux tirets et du nom de l'icône.
Les SVG noirs ont été convertis en PNG de 256 pixels sur fond blanc pour les fiches et les PDF.
Voir [les crédits et licences](../../public/bestiaire-assets/ng/LICENSES.txt).

## Import et vérification

Lors de la génération du site, `load_ng` garde le Squelette existant et publie le second
sous `squelette-ng`, nommé « Squelette (NG) ».
Dans Initiative, rechercher « Cardenveil NG » ou « Composant de rencontre ».

Les 32 profils relus et les 257 profils issus de la conversion assistée restent soumis
à validation mécanique par le MJ. Aucune fiche n'est marquée vérifiée par cet import.
Les tests `tests/test_bestiary_ng.py` vérifient les règles d'équilibrage et l'accord avec les sources.
Le parcours navigateur se lance depuis `web/initiative-app` avec
`node scripts/smoke-bestiary-ng.cjs http://127.0.0.1:8000`.
