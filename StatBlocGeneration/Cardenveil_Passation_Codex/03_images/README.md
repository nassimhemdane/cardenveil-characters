# Références visuelles des 48 PNJ

`images_48.json` et `images_48.csv` associent chacun des 48 fichiers convertis à une URL d’illustration directe, à la fiche source et à un identifiant stable. Les 48 chemins ont été relevés dans le champ `image` de la base 5e-bits 2014, et correspondent à leur créature source (pas une recherche par nom français approximative).

- Base : https://github.com/5e-bits/5e-database/blob/main/src/2014/en/5e-SRD-Monsters.json
- Documentation des images : https://github.com/5e-bits/5e-srd-api/blob/main/apps/api/README.md
- Exemple Gobelin : https://www.dnd5eapi.co/api/images/monsters/goblin.png
- Exemple Dragon bleu adulte : https://www.dnd5eapi.co/api/images/monsters/adult-blue-dragon.png

Les chemins sont attestés par les métadonnées source ; le téléchargement des binaires et le rendu effectif n'ont pas été vérifiés (l'accès direct aux deux exemples a échoué depuis l'outil de recherche). Aucune illustration de monstre n'est embarquée. La licence du SRD textuel ne garantit pas les droits sur ces illustrations. Vérifier les droits pour la présentation, en particulier si publique ou diffusée, et avant toute mise en ligne/redistribution. Pour une démonstration privée, utiliser les références uniquement dans le cadre autorisé par leurs conditions ; si le statut est incertain, employer un portrait de remplacement local (silhouette ou illustration dont les droits sont établis). Ne pas contourner les restrictions d'accès.

## Intégration dans le MVP

1. Indexer par `id` / `source_id`, pas par nom affiché.
2. Vérifier le HTTP, le type MIME et le rendu des URL, en parallèle avec une concurrence raisonnable et un timeout court. Ne pas bloquer le démarrage de l'application.
3. Si la licence permet la copie locale, enregistrer dans le dossier d'assets existant de l'application (le `local_image_path` est une suggestion relative à ce dossier, pas un chemin existant). Conserver source, auteur/licence lorsque connue. Sinon ne pas mettre l'image en cache ou redistribuer.
4. Rendre un placeholder local immédiatement si indisponible ou droits non établis. Prévoir le remplacement via les assets existants sans modifier les stat blocks.
5. Laisser les JSON sources intacts. Le mapping image peut rester un sidecar, ou renseigner `ImageURL` dans une copie exportée Improved Initiative lorsque cela est approprié. Aucune nouvelle clé racine dans cet export.
6. Pas de recherche d'images ni de génération d'illustrations pour les 286 autres fiches dans le périmètre MVP.
