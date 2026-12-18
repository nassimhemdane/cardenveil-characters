# Bestiaire Cardenveil NG

La collection provient de `Cardenveil_bestiaire_NG.zip`. Le fichier `creatures.json` reprend
le tableau des 289 fiches natives de `bestiaire_cardenveil_ng.json`. Les 19 identifiants
de `composants.json` distinguent les composants des 270 profils autonomes.
Les quatre références identiques aux créations existantes, les archives et les deux
éléments environnementaux ne constituent pas des combattants supplémentaires.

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
sous `squelette-ng`. Les deux Eryx sont distingués par les mentions « mage » et « dague ».
Dans Initiative, rechercher « Cardenveil NG » ou « Composant de rencontre ».

Les 32 profils relus et les 257 profils issus de la conversion assistée restent soumis
à validation mécanique par le MJ. Aucune fiche n'est marquée vérifiée par cet import.
Les tests `tests/test_bestiary_ng.py` comparent les données de combat à la source.
Le parcours navigateur se lance depuis `web/initiative-app` avec
`node scripts/smoke-bestiary-ng.cjs http://127.0.0.1:8000`.
