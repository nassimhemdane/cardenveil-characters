# Site Cardenveil

> Mise à jour Initiative : `/initiative/` embarque désormais la source complète
> d'Improved Initiative 3.17.4, avec son format JSON générique natif. Aucun
> personnage Cardenveil n'est injecté. La documentation technique à jour est
> dans [`initiative-app/CARDENVEIL.md`](initiative-app/CARDENVEIL.md).

La page `/initiative/` fournit un tracker de combat local compatible avec les
fiches Cardenveil : bibliothèque des personnages publiés, import JSON/ZIP,
initiative, tours et rounds, PV, conditions, réactions, sauvegardes de
rencontres et écran joueurs synchronisé entre onglets. Elle conserve ses
données dans le navigateur et ne nécessite aucun backend. Ses sources et tests
vivent dans `web/initiative-app`.

La page `/atelier/` est un espace local avec fiche éditable, import JSON/ZIP,
jets simples et commandes MJ. Elle conserve les données dans IndexedDB sans compte
ni serveur. Le lien Atelier est ajouté après les règles dans la navigation ; les fiches
proposent de l’ouvrir directement. Les sources vivent dans `web/atelier-app`.
Node.js 22.12+ est requis pour compiler cette page ; `site.cmd build` et le build
Cloudflare exécutent aussi sa compilation. Voir `web/atelier-app/README.md`.

La page `/forge/` gère les personnages joueurs : brouillons et personnages validés, création,
import/export de fiches `*.rpsheet.json`, conservation dans IndexedDB. Ses sources vivent dans
`web/atelier-app/src/forge` (entrée Vite `forge.html`, copiée vers `web/public/forge/`). La fiche
vierge et les types qu'elle valide sont générés depuis `cardenveil-core` par
`py -3.11 scripts/export_forge_schema.py`. Les textes des règles (races et illustrations,
compétences, aspects, malus), l'index des pictogrammes et l'analyse de la banque des capacités
publiées (coûts médians, profils) sont générés par `scripts/export_forge_reference.py`,
`scripts/export_forge_pictos.py`, `scripts/export_forge_capacity_bank.py` et, pour l'onglet
Créatures (format `cardenveil-npc` du bestiaire et du tracker), `scripts/export_forge_creature_bank.py` ;
`tests/test_forge_schema.py` signale un fichier généré périmé.
Conception : [`docs/character-builder/fondations.md`](../docs/character-builder/fondations.md).

Le site est statique. Ses données sont générées depuis les archives canoniques de `Final/` avec
le parseur officiel de `cardenveil-core`.

```powershell
web\site.cmd build
web\site.cmd preview
```

Ouvrir ensuite `http://localhost:8000/`.

Les tests Initiative se lancent séparément, sans reconstruire le site :

```powershell
web\site.cmd test-initiative
```

`build`, `preview` et `gm` compilent Initiative sans exécuter ses tests.
Pour vérifier les interactions dans Chrome sur le site local déjà lancé :

```powershell
cd web/initiative-app
npm run test:static -- chrome http://127.0.0.1:8000/initiative/
```

Le module optionnel Agent MJ se lance avec `web\site.cmd gm` après installation de
`.[gm-gemini]`. Il ajoute un chatbot de règles au même site ; voir [le guide](../docs/rules-chat.md).

Les champs éditoriaux du catalogue vivent dans `web/catalog-metadata.json`. Initialiser les entrées,
les valider, puis les recopier dans un `metadata.json` interne à chaque archive :

```powershell
py web/metadata.py init
py web/metadata.py validate
py web/metadata.py sync
py web/build.py
```

Tous les champs sont facultatifs :

```json
{
  "mimyr": {
    "difficulty": 3.5,
    "class": ["Mage", "Invocateur"],
    "creator": "",
    "loreSummary": "Résumé éditorial validé.",
    "gameplaySummary": "Résumé de gameplay validé."
  }
}
```

`difficulty` accepte les valeurs de 0,5 à 5 par pas de 0,5. Chaque classe doit appartenir au lexique
global `classVocabulary`; plusieurs classes sont permises. Le générateur n'invente aucune valeur
manquante. Seule la commande
explicite `metadata.py sync` modifie les archives pour y inclure leur copie de `metadata.json`.

## Routine de mise à jour

1. Ajouter, remplacer ou retirer les archives dans `Final/`.
2. Exécuter `web\site.cmd build` pour créer les nouvelles entrées de métadonnées et reconstruire
   le site.
3. Modifier les champs éditoriaux dans `web/catalog-metadata.json`.
4. Relancer `web\site.cmd check`.
5. Commit et push : Cloudflare Pages redéploie automatiquement le site.

La commande `preview` lance également une prévisualisation sur `http://127.0.0.1:8000`.

## Pages HTML par personnage

Le build génère `/personnages/<identifiant>/` et un index `/personnages/`.
Ces pages contiennent les données complètes de la fiche dans leur HTML, sans nécessiter
JavaScript ni appel réseau. Avec JavaScript, le rendu interactif habituel utilise une copie
embarquée du même payload, générée dans la même passe que le catalogue.
Les cartes du catalogue pointent vers ces URL ; les anciens liens `?character=...` restent
compatibles, mais les nouveaux liens sont à privilégier pour partager une fiche.
Les sorties `web/public/personnages/` sont régénérables et ignorées par Git.
Cela facilite la lecture par les robots, sans garantir leur accès ni leur indexation.

## Bibliothèque des règles

`/regles/` suit un parcours : comprendre le jeu, créer et faire évoluer un personnage,
jouer une partie, consulter les aides de jeu puis les références et versions.
Le menu, les chapitres et leurs sommaires fonctionnent sans JavaScript ; la recherche locale
utilise un index généré au build. Le contenu public est limité explicitement dans
`web/rules_pages.py` : les documents techniques internes de `docs/` ne sont pas publiés.

La source publique unique est `docs/rules/fragmented/*.md`, lue directement à chaque build par
`web/fragmented_rules.py`. Huit documents produisent neuf chapitres joueurs : les races sont extraites
du document de création, et `glossaire.md` (`/regles/glossaire/`) est rédigé directement dans le dépôt. Le manifeste sert uniquement à associer les chapitres et leurs
illustrations ; ses empreintes historiques ne peuvent pas bloquer une correction Markdown.
Le groupe « Règles pour MJ » vient des documents marqués `"audience": "mj"` dans le manifeste
(`mj/fiche-combat.md` → `/regles/fiche-mj/`). `"language": "fr"` publie le même texte français
dans l'édition anglaise, sans traduction.
Les anciennes transcriptions PDF dans `docs/rules/sources/` restent des références internes ;
elles ne remplacent jamais les règles actuelles sur le site.

Le rendu des fiches Markdown couvre leurs titres, paragraphes, listes, code inline, gras et
tableaux. Les sorties `web/public/regles/` sont régénérées par `web/build.py` et ignorées par Git.

Chaque chapitre propose la recherche globale, avec classement par pertinence, surlignage et
affichage progressif des résultats. Le sommaire reste accessible sur mobile. Les boutons
« Texte agrandi » et « Lecture claire » mémorisent les préférences dans le navigateur ; sans
JavaScript, les textes, sources et liens de navigation restent disponibles. L'accueil propose
également un parcours de première lecture : bases, personnage, combat.

## Configuration Cloudflare Pages

Relier le dépôt Git au projet Pages avec cette configuration :

```text
Commande de build : sh web/cloudflare-build.sh
Dossier de sortie : web/public
Répertoire racine : laisser vide
```

Les pages pas encore publiées sont masquées en ligne seulement : `cloudflare-build.sh`
définit `CARDENVEIL_HIDDEN_PAGES` (actuellement `combat,aventures,gm`). `web/publication.py`
retire leurs liens de la barre de navigation et des pages, supprime leurs dossiers du
déploiement et écrit `_redirects` pour renvoyer leurs URL vers l'accueil. Le masquage de
`gm` retire aussi le guide des règles de l'accueil, qui dépend de l'API locale de l'Agent MJ.
Pour publier une page, retirer son identifiant de cette liste puis pousser. Le site local
(`site.cmd build` ou `preview`) reste complet.

Les archives et les images sont intégrées au déploiement. Pour activer le partage
d’Initiative entre ordinateurs, lier une base Cloudflare D1 au projet Pages
sous le nom `INITIATIVE` puis redéployer. Voir le [guide de partage](../plans/GUIDE_CARDENVEIL_INITIATIVE.md#partager-avec-un-autre-ordinateur).

## Publier sur le site depuis la Forge

Le bouton « Publier sur le site » (Forge, onglet Personnages) liste :

- les personnages du catalogue modifiés dans la Forge, qui **écrasent** la version publiée ;
- les personnages créés dans la Forge, qui sont **ajoutés** au catalogue (identifiant modifiable).

Les personnages cochés deviennent des archives `Final/<id>.zip` (fiche, images dans
`assets/<id>/`, `metadata.json`), écrites dans le dépôt GitHub en un seul commit par
`functions/api/publish.js`. Cloudflare Pages reconstruit ensuite le site (3 à 5 minutes).

Configuration, une seule fois, dans Cloudflare Pages → Paramètres → Variables et secrets
(environnement Production), en type « Secret » :

- `FORGE_PUBLISH_PASSWORD` : le mot de passe demandé dans la Forge ;
- `GITHUB_TOKEN` : un jeton GitHub « fine-grained » limité au dépôt, avec la permission
  « Contents : Read and write ».

Facultatif : `GITHUB_REPO` (défaut `nassimhemdane/cardenveil-characters`) et `GITHUB_BRANCH`
(défaut `main`). Après l'ajout des secrets, relancer un déploiement.

Le build Cloudflare exporte `CARDENVEIL_I18N_FALLBACK=1` : un texte sans traduction anglaise
reste affiché en français au lieu de bloquer la publication (le build local reste strict).
Les pictogrammes dont la capacité a été renommée sont retirés au build ; la fiche montre alors
son illustration jusqu'au prochain passage du modèle de pictogrammes. La classe, la
difficulté et les résumés d’un nouveau personnage sont à compléter dans `web/catalog-metadata.json`.

### Publier des créatures dans le bestiaire

L'onglet Créatures de la Forge et l'éditeur de créature ont le même bouton, « Publier dans le
bestiaire ». La fiche est écrite dans `web/bestiaire/forge/<id>.json` et son portrait dans
`web/public/bestiaire-assets/forge/`. Avec l'identifiant d'une créature du site, elle la remplace ;
supprimer le fichier rétablit la fiche d'origine. Nom, tier, niveau et PV sont obligatoires. Une fiche
inutilisable est ignorée au build avec un avertissement ; si elle ne tient pas sur une page A4, elle est
publiée sans PDF.

L'éditeur de créature a la même section « Préparation pour le site » que celui des personnages (ci-dessous).
Le résumé, la difficulté et les pictogrammes validés vont dans `web/bestiaire/preparation.json`, à part de la
fiche native ; un pictogramme est retrouvé par le nom de sa capacité. Republier sans les refaire les conserve.

### Profil abstrait d'une créature

`web/atelier-app/src/forge/rules/distribution.js` déduit trois niveaux, chacun modifiable :

1. **Puissance** : par équivalent joueur, 200 PV, 20d6 de dégâts par round et 1,5 d'économie d'action.
2. **Répartition** : jauge résistance ↔ dégâts (de −50 à +50 %), puis nombre d'Actions, Bonus Actions et Réactions.
3. **Budget de dégâts** par utilisation, 70 % sur les Actions par défaut ; A × bA + BA × bBA + ½ × R × bR = budget.

L'état est dans `abstract.repartition` (absent : rien n'est automatique, cas des fiches existantes). Une valeur
saisie à la main est fixée (`manuel`) et le reste se recalcule autour ; la vider la rend au calcul.

## Préparation pour le site (éditeurs de la Forge)

La dernière section de l'éditeur, « Préparation pour le site », propose trois outils facultatifs ;
la fenêtre « Publier sur le site » signale par une alerte ce qui n'est pas fait ou est à refaire
(fiche modifiée depuis), sans bloquer la publication.

- **Archiveur d'images** (dans le navigateur) : mêmes réglages que le core
  (`ImageCompressionConfig`) : 512 px pour le portrait, 384 px pour les autres images, palette de
  128 couleurs par coupe médiane avec tramage Floyd–Steinberg, PNG indexé.
- **Résumé et difficulté** : `functions/api/forge-ai.js` (tâche `metadata`) appelle Gemini
  (`gemini-3.1-flash-lite`) avec la consigne de `scripts/fill_catalog_metadata.py`. Le résultat,
  modifiable, est écrit dans `web/catalog-metadata.json` au moment de la publication.
- **Pictogrammes** :
  - étape 1, Gemini (tâche `annotate`) : annotation ontologique V0.4 des capacités et du totem,
    contrat `cardenveil-picto/1.0`, contrôlée côté serveur (concepts, rôles, familles) ;
  - étape 2, `picto_model` sans modèle de langage : la Forge combine la table concept × icône
    exportée par `D:\Cardenveil\picto_model\export_site_table.py` (`web/public/pictos/model/`,
    CLIP ViT-L/14, alpha 0,4, filtre fantasy) et fait l'affectation hongroise. Les glyphes de toute la
    banque sont dans `web/public/pictos/bank/` : game-icons.net et une banque complémentaire
    médiévale-fantasy (héraldique, bêtes, runes, alchimie, astrologie…), normalisée en une seule encre
    et décrite dans `D:\Cardenveil\picto_model\README.md`. Le sélecteur de la Forge cherche dans
    `web/public/pictos/library.json` (libellés, mots-clés, concepts), écrit par
    `scripts/export_forge_pictos.py` ; les licences sont dans `web/public/pictos/LICENSES.txt`. Le résultat est écrit dans
    `web/public/pictos/mapping.json` à la publication.

Gemini utilise les secrets déjà configurés pour le guide (`GEMINI_API_KEY`,
`GEMINI_FREE_TIER_CONFIRMED=1`) et le mot de passe de publication (`FORGE_PUBLISH_PASSWORD`).
Les données de la consigne et du vocabulaire sont générées par
`py -3.11 scripts/export_forge_ai.py` (`functions/_lib/forge-ai-data.js`). Après un changement de
l'ontologie ou du modèle, relancer ce script et `export_site_table.py`.

### Annotation par Gemini

Chaque demande montre à Gemini, pour chaque capacité, les 8 capacités déjà annotées les plus proches
(`functions/_lib/annotation-examples.js`, recherche par mots, sans modèle ni appel réseau). Les 639 exemples viennent
de `py -3.11 scripts/export_forge_annotation_examples.py` : à relancer quand des annotations sont ajoutées ou corrigées.

Mesure sur 134 capacités et Totems de 14 personnages absents des exemples et des réglages, avant → après, en %
(entre crochets, intervalle à 95 % de l'écart) : F1 des concepts visuels 60,1 → 64,7 [+0,3 ; +8,9] ; F1 des concepts de règle
68,7 → 71,9 [−4,1 ; +10,3] ; type de dégâts 82,1 → 88,1 [−1,6 ; +13,1] ; même pictogramme que la référence
42,5 → 48,5 [−5,0 ; +16,6] ; concept principal trouvé 72,4 → 70,1 [−8,8 ; +4,3]. Seul le premier écart est établi. La référence a été
annotée par des agents LLM, pas par des humains : ces scores mesurent un accord avec elle, pas une vérité.
Essayés sans gain clair : réflexion activée, liste fermée de concepts dans le schéma, description de l'image avant
les concepts. Demander davantage de concepts n'a pas aidé. Banc d'essai : `D:\Cardenveil\onto_model\gemini`.

La consigne contient aussi les définitions de l'ontologie V0.4.1 (`Ontologies/cardenveil_ontology_v0.4/definitions_fr.tsv`,
à modifier puis relancer `enrich_v04.py` et `export_forge_ai.py`) et ne propose plus les concepts modernes. Mesure sur 105 éléments de
12 autres personnages, préparation précédente → avec définitions : concept principal 65,7 → 69,5 [−3,2 ; +11,0], concepts
visuels 60,6 → 62,2 [−2,1 ; +6,4], concepts de règle 72,1 → 75,8 [+0,5 ; +7,4], même pictogramme 39,0 → 35,2 [−10,5 ; +4,2],
première famille 87,6 → 83,8 [−7,1 ; −0,9]. Stabilité de Gemini quand l'ordre et les exemples changent (F1 des concepts
visuels), même vocabulaire sans → avec définitions : 74,3 → 79,9 [+0,5 ; +11,2]. Sur les 13 personnages de réglage, l'accord
n'a pas progressé. « Soin » y est compté comme « Vie » et les quatre autres concepts ajoutés sont ignorés, car la référence
est antérieure.

## Capacité depuis un texte (Forge, section Totem et capacités)

Le bouton « Depuis un texte » traduit une capacité décrite en langage naturel :

1. Gemini (`functions/api/forge-ai.js`, tâche `ability`) l'écrit dans le formalisme de l'ontologie V0.4 :
   schéma universel `ability.universal.schema.json`, profil `cardenveil` (activation, cibles, zones,
   jets, effets construits avec les 28 opérations, événements, durées). Ce qui n'est pas exprimable va dans
   `unresolved`, recopié mot pour mot.
2. `functions/_lib/ability-validate.js` vérifie ce formel sans modèle : schéma et invariants de
   `validate_v03.py`. En cas d'écart, Gemini a droit à une seule correction ; les écarts restants sont affichés.
3. Gemini rédige la capacité de fiche à partir du formel seulement ; l'utilisation (Action, Réaction,
   Concentration…) est lue dans le formel. Le coût de base est fixé à 10 ; la réduction d'incantation et le
   coût total sont calculés par la Forge.

La fenêtre montre « ce que la machine a compris » (lecture du formel), les clauses non exprimées, la forme
JSON, et les champs de la capacité, modifiables avant l'ajout. Les données (grammaire générée depuis le
schéma, vocabulaire Cardenveil, exemples vérifiés par `validate_v03.py`) sont produites par
`D:\Cardenveil\spell_benchmark\env\Scripts\python.exe -X utf8 scripts/export_forge_ability.py`.

## Forge et ChatGPT (connecteur MCP)

La Forge expose un serveur MCP pour un connecteur ChatGPT, à l'adresse
`/api/mcp/<clé Forge>`. La clé est créée dans la Forge (bouton « ChatGPT ») et reste dans le
navigateur ; la base ne garde que son empreinte SHA-256.

- `functions/_lib/mcp.js` : protocole MCP (HTTP, réponses JSON) et outils : règles de création,
  PJ et PNJ publiés, `verifier_fiche`, `envoyer_vers_forge`, lecture des fiches envoyées depuis la Forge.
- `functions/_lib/inbox.js` et `functions/api/forge-inbox.js` : boîte d'envoi dans la base D1
  `INITIATIVE` (table `forge_inbox`, créée au premier envoi), 7 jours, 50 fiches en attente au plus.
- `web/atelier-app/src/forge/server/core.js` : les règles de la Forge (validation, « Synchroniser »,
  règles de tier) ; empaqueté dans `functions/_lib/forge-core.js` par `npm run build:mcp`
  (lancé au build Cloudflare et avant `npm test`, fichier ignoré par Git).

Une fiche envoyée par ChatGPT s'ouvre par le lien `/forge/#recevoir=<id>` ou depuis la rubrique
« Reçues de ChatGPT » de la Forge, toujours en brouillon.

## Fiches HTML A4 imprimables

Le bouton « Fiche A4 / Imprimer » ouvre `print.html?character=<identifiant>`. Cette vue en lecture
seule affiche des feuilles blanches de 210 × 297 mm, avec portrait, caractéristiques, combat,
narratif et totem pleine largeur. Le recto reprend les cadres des exemples `htmls/recto.html` ;
le verso reprend le tableau à sept colonnes de `htmls/verso.html` (visuel, description, valeur,
coût, incantation, sauvegarde, utilisation). Ces exemples sont des captures de Toupou : le rendu
les reconstruit en vrai HTML, sans réutiliser leur image de fond ni leurs champs modifiables.
Seuls les aspects narratifs renseignés sont imprimés, dont l'instinct. Le physique utilise un
cadre compact et trois emplacements d'armes figurent sous le combat. L'équipement, l'inventaire,
les ressources et les notes personnelles restent au recto ; toutes les capacités occupent le
verso. Les titres en début de page et les bonus chiffrés des compétences sont retirés ; une
parade vide remplace les PV actuels. Le coût affiche la formule « base − incantation = final », avec trois
petites cases E (éveil), C (couleur), A (arme), lettres au-dessus et réductions connues à
l'intérieur. L'incantation conserve sa colonne dédiée.

Le bouton « Vider la fiche » efface les caractéristiques, les compétences entraînées, les
valeurs de combat et les armes uniquement dans l'aperçu imprimable. Les rubriques de progression,
tokens, cartes min/max, réductions, maîtrises d'armes et provisions conservent leurs libellés et
des champs vides à remplir, dans deux colonnes compactes. Les capacités connues/préparées,
maîtrises élémentaires, cartes et tokens, actions, réactions et tokens libres sont omis dans ce mode.
Le narratif et les descriptions des capacités sont conservés. Le coût conserve seulement sa base,
alignée à gauche pour compléter les réductions à la main, et les cases E/C/A sont vides.
Un cadre de dons à remplir occupe l'espace restant au bas du recto. « Restaurer la fiche »
rétablit l'aperçu rempli sans modifier les données du personnage.

Le rendu attend les images et les polices puis ajuste séparément l'échelle de chaque face pour
tenir sur deux pages, sans tronquer le texte ni les images. Les marges latérales et supérieure
sont de 4 mm ; 8 mm sont réservés en bas pour le pied de page. Les polices de départ sont de
9 pt pour le corps et 8,5 pt pour le tableau. Les copies identiques du texte du totem dans
l'ancien champ d'inventaire ne sont pas imprimées deux fois. Les métadonnées éditoriales ne
sont pas imprimées. Aucune donnée de l'archive n'est modifiée.

Le navigateur assure l'impression et l'enregistrement PDF : sélectionner A4, échelle 100 % et
désactiver ses en-têtes/pieds de page. Les navigateurs Chromium sont utilisés pour la validation.
Le build du site ne produit plus de fichiers PDF et ne nécessite plus les dépendances PDF.
L'ancien exporteur Python reste disponible pour les consommateurs existants du core.

Le menu « Format → Cartes de capacités » de l'aperçu A4 ouvre les planches de cartes
(`print.html?character=<identifiant>&view=cards`). Le mode automatique choisit 9 cartes de
63 × 88 mm par recto, ou 4 grandes cartes de 94 × 132 mm si les descriptions l'exigent.
La hauteur de l'illustration et le texte s'ajustent sans passer sous 7 pt pour les règles.
Le format compact bascule sur le grand format si une capacité ne peut pas y tenir.
Chaque recto conserve l'illustration, la description complète, la valeur et son bonus,
l'utilisation, l'incantation, la sauvegarde, la préparation, la formule du coût et les réductions
E/C/A. « Vider la fiche » affiche le coût de base et vide les cases de réductions sur les cartes.

Chaque planche de rectos est suivie de sa planche de versos à enseignes (pique, cœur,
trèfle, carreau). Les colonnes des versos sont inversées pour l'impression recto verso sur
bord long, y compris les emplacements vides de la dernière planche. Imprimer en A4 à 100 %,
avec les arrière-plans activés et sans en-têtes/pieds de page du navigateur, puis découper
le contour des cartes. Les fichiers partagés `ability-cards.js` et `ability-cards.css` utilisent
la langue de la page et les données de son catalogue français ou anglais.

## Éditions française et anglaise

Le français conserve ses URL ; l'anglais utilise `/en/`. Le sélecteur conserve l'URL de la
fiche, ses paramètres et son ancre, puis mémorise le choix dans le navigateur. Sur l'accueil
sans paramètres, `/api/locale` utilise le pays fourni par Cloudflare ; sans cette information,
la langue du navigateur sert de repli. Les liens directs choisissent leur propre langue.

Les traductions sont versionnées dans `web/i18n/` et `docs/rules/en/`. Le build
`py -X utf8 web/build.py` ne contacte aucun service de traduction. Il refuse les sources
modifiées sans actualisation de leurs traductions, ainsi que les textes manquants. Les
archives anglaises conservent les clés, valeurs numériques et images des archives françaises.
Les index de recherche sont séparés ; le corpus anglais ne réutilise pas les anciens
embeddings français. Les ancres des règles restent identiques entre les deux langues.

Pour mettre à jour les contenus, traduire et relire les nouvelles entrées en respectant
`docs/translation-audit-fr-en.md`. Le script facultatif `scripts/translate_site.py` utilise
uniquement Ollama sur `127.0.0.1:11435`, avec le modèle déjà installé ; aucun service externe
ni repli cloud n'est prévu. Les corrections éditoriales sont conservées dans
`web/i18n/reviewed-overrides.en.json`. `scripts/review_translations.py` applique ces corrections
et produit un rapport numérique à relire. Les scripts d'interface sont générés de façon
déterministe par `py scripts/localize_javascript.py` depuis le dictionnaire TSV.

Après actualisation, `py web/build.py --collect-translations` recense les libellés HTML
restants dans `web/i18n/ui-pending.json`. Compléter le dictionnaire, relancer le build complet,
puis vérifier `tests/test_localization.py`, `tests/test_translation_browser.py` et les tests
des assistants. Le document `docs/translation-progress.md` indique l'état de validation.


### Fiches imprimables du bestiaire

Sur chaque créature, **Fiche PDF** ouvre la page d’impression des personnages avec
l’aperçu A4 du PDF, le téléchargement, la version vierge et les cartes de capacités.
Le catalogue regroupe les PDF individuels
dans **Fiches PDF · ZIP**. La génération par `py -X utf8 web/build.py` utilise les dépendances
de l’export PJ, à installer une fois avec `py -m pip install -e ".[pdf-assets]"`.
Les fichiers se trouvent dans `web/public/pdfs/bestiaire/`. Le commentaire de l’archive
conserve les empreintes des sources et des PDF pour éviter de les recalculer à chaque lancement.

Le rendu A4 garde les textes de combat sur une seule page et vérifie les marges.
Les pictogrammes proviennent de `web/public/pictos/`. Le rapprochement local utilise les
concepts visuels V0.4, les associations déjà calculées pour les PJ et les synonymes du bestiaire.
Il fonctionne hors ligne, sans exécuter CLIP. Le test dédié se lance avec
`py -m pytest tests/test_bestiary_pdf.py`.
