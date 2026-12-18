# Cardenveil — dossier de passation Codex

**Objectif : MVP utilisable rapidement pour une présentation.** Intégrer le bestiaire et les PJ déjà existants dans l'application Cardenveil et son outil de gestion d'encounter. La visualisation et la compatibilité des données priment sur la conversion massive de nouvelles créatures.

## Démarrage

1. Extraire cette archive dans un sous-dossier du dépôt Cardenveil (par exemple `handoff/cardenveil/`, sans écraser les fichiers existants).
2. Ouvrir le dépôt Cardenveil dans Codex, puis lui donner `PROMPT_CODEX.md` et `AGENTS.md` de ce dossier. Le prompt est prêt à être copié. Les consignes AGENTS.md s'appliquent à cette mission ; ne pas remplacer un AGENTS.md existant à la racine du dépôt.
3. Codex doit inspecter d'abord le code, les PJ existants et l'outil d'encounter, puis réaliser le MVP dans le code en réutilisant l'architecture et le design existants.

| Dossier | Contenu |
|---|---|
| `01_regles_originales/` | 9 fichiers originaux du projet, dont le guide de conversion prioritaire, le modèle JSON Improved Initiative et les règles PJ/combat/encounter. |
| `02_bestiaire_et_convertisseur/` | 48 JSON PNJ, index CSV et JSON, compendium indexé, notes de conversion, données sources éditoriales et scripts Python, lanceur Windows, documentation et attribution. |
| `03_images/` | 48 URL directes d'illustrations associées aux PNJ (JSON et CSV), source et précautions d'utilisation. |
| `04_arene_reference/` | Image du temple de jungle et description spatiale originale, référence optionnelle pour la démonstration. |

## État réel des données

- 48 conversions individualisées V0.1 sur 334 entrées du corpus SRD 5.1 (2014), soit 14,4 %. Les 286 autres entrées ne sont pas finalisées. Ne pas lancer le corpus complet avant validation du MVP.
- Les JSON respectent les clés du modèle fourni; l'import réel dans Improved Initiative et l'équilibrage en partie n'ont pas été validés. Le compendium indexé est un dictionnaire de données, pas un fichier d'import natif garanti.
- Les PJ effectivement existants et le code de l'application Cardenveil ne sont pas fournis dans cette archive : Codex doit les retrouver dans le dépôt de travail. `personnage.md` documente les règles PJ, ce n'est pas le jeu de fiches de personnages.
- Les règles de conversion originales sont reproduites sans modification. Les anciens formats et règles sont conservés comme références historiques; ils ne doivent pas contredire le guide le plus récent.
- Les hypothèses de conversion déjà utilisées sont dans `02_bestiaire_et_convertisseur/LISEZ_MOI.md` et `sortie/notes_conversion.json`. Elles ne sont pas de nouvelles règles générales validées.
- Les 48 liens visuels sont issus des métadonnées 5e-bits ; les images elles-mêmes et leurs droits ne sont pas vérifiés ni inclus. Une interface complète avec placeholders vaut mieux qu'un blocage sur les images.
