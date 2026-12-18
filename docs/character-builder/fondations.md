# Forge (Character Builder) — Analyse et fondations

Statut : **étapes A, B et C implémentées** (2026-12-18) — les critères d'acceptation de la première version sont couverts. Route : `/forge/`.

## 0. Décisions validées

| Sujet | Décision |
|---|---|
| Nom et route | **Forge**, `/forge/`, lien après « Personnages » dans la navigation |
| Format | **La fiche `rpsheet` des pages personnages, sans enveloppe.** Le fichier exporté est un rpsheet pur, chargeable par `cardenveil-core` |
| Statut brouillon / validé | Métadonnée **locale à la Forge**, jamais écrite dans la fiche ; tout import arrive en brouillon |
| Archétype | Ignoré (métadonnée éditoriale du catalogue) |
| Aspects | **4 au choix parmi les 8** champs de `narrative` ; un aspect est choisi s'il est renseigné |
| Pictogrammes | Aucun pour l'instant |
| Ton visuel | Sobre, identique au thème clair du site |
| Arrondis | **Toujours à l'entier inférieur**, sans exception (règle core `rules.rounding.floor`) |
| PV max | **60 + 5 × Force** (règle core `character.health.max`, désormais canonique) |
| Description | Donnée abstraite, champ facultatif, enregistré dans `notes` (seul champ libre du rpsheet) |
| Maîtrises | « 4 compétences » = **4 maîtrises** ; par caractéristique, **pas plus que le modificateur** (mod ≤ 0 → aucune) ; les maîtrises raciales (Humain +2, Demi-Elfe +1) **peuvent dépasser ce plafond** |
| Bonus raciaux chiffrés | Jamais automatiques : appliqués par le **bouton** « Appliquer les bonus raciaux » (avec annulation) |
| Bonus de compétence | Copies du calcul : **réécrits automatiquement** à chaque modification d'un brouillon |
| Synchroniser | Un bouton (bandeau de l'éditeur) écrit **tous** les calculs : statistiques dérivées, effets de l'équipement, bonus raciaux, coûts des capacités ; annulable. Rien d'autre ne s'écrit sans action |
| Équipement | Mêmes règles que l'Atelier : déflexion = somme des pièces, armure = armure des pièces (+1 Drakéide), volonté + casque, initiative + gantelets, mouvement + bottes. La **parade reste manuelle** : la fiche ne dit pas quelle arme est en main |

## 1. Analyse de l'existant

### 1.1 Architecture du site

- Site **statique** généré par `web/build.py` dans `web/public/`, déployé sur Cloudflare Pages
  (`web/cloudflare-build.sh`). Aucun backend obligatoire.
- Pages Python (`static_pages.py`, `rules_pages.py`, `bestiaire_pages.py`, `aventures_pages.py`…)
  + JS vanilla (`app.js`, `catalogue.js`, `rules.js`…).
- Applications interactives en **Svelte 5 + Vite** dans `web/atelier-app/` : `/atelier/` (VTT + fiche
  éditable), `/combat/` (copié hors de `/atelier/` par le plugin `combat-entry` de `vite.config.js`).
- Navigation : source unique `web/navigation.html`, réécrite dans toutes les pages par
  `navigation.py` (les dossiers `atelier/`, `combat/`, `initiative/` sont exclus de la réécriture).
- EN : seuls `index.html`, `print.html`, `gm/index.html` sont localisés ; toute chaîne manquante dans
  `i18n/ui.en.json` fait échouer le build ; tout JS listé dans `SCRIPTS` exige un fichier EN relu et
  une empreinte sha256. **Conséquence : on ne touche pas à `app.js` et la nouvelle page démarre en FR
  seul**, comme l'Atelier.

### 1.2 Format de personnage existant

- **Contrat canonique : `*.rpsheet.json` (schemaVersion 1)**, modélisé 1:1 par
  `src/cardenveil/domain/sheet.py` (ADR 0005). Le désérialiseur Python **rejette toute clé inconnue**
  et vérifie strictement les types scalaires (`int|str` : `""` si vide).
- Clés déjà présentes et utiles au builder : `id`, `createdAt`, `updatedAt`, `identity.{nom, joueur,
  niveau, race, alignement, age, taille, poids, yeux, peau, cheveux}`, `portrait`, `stats`,
  `progression`, `derived`, `defense`, `resources.tokens`, `skills.<16>.{trained, bonus}`,
  `weapons`, `equipment` (7 emplacements), `inventoryItems`, `totem.{nom, description, image}`,
  `capacities[]` (coût par couleur, usage, incantation, sauvegarde), `abilityControls`,
  `weaponMasteries`, `elementalMasteries`, `feats`, `narrative.{background, objectif, liens,
  traitsSpeciaux, personnalite, reputation, education, croyances, cicatrices, pulsion,
  maniesEtTics, instinct}`.
- **Absents du format** : statut temporaire/validé, archétype, origine, identifiant de race stable,
  provenance d'une propriété, résistances/vulnérabilités structurées, talismans, sélection des
  4 aspects.
- Autres formats à **ne pas confondre** : `web/public/data/characters.json` (rpsheet + `catalog`,
  `download`, `printUrl`, `pageUrl` — refusé tel quel par Python), format Improved Initiative,
  acteurs de `src/combat/`, `domain/models.py` (modèle anglais non branché).
- Données réelles (68 fiches) : stats à 52 dans 67 cas, `niveau` souvent vide, races en texte libre
  et orthographes variables, `skills.*.bonus` incohérent dans ~77 % des cas (cache non fiable).

### 1.3 Atelier (`web/atelier-app`)

- `vendor/sheetEngine.js` (pur, 2 268 lignes) : `createEmptyCharacterSheet()`, `statModifier`,
  `tokensFromStats`, `computeDerived` (avec `derived.overrides`), `SKILL_TO_STAT`, `SKILL_LABELS`,
  `SKILL_GROUPS`, `RACE_TRAITS`, `EQUIPMENT_CATALOG`, `PROPERTY_TAGS`, `normalizeRaceName`.
- Persistance : IndexedDB `cardenveil-atelier-v1`, **un seul emplacement** `'sheet'`, pas de liste,
  pas d'export, pas de statut. `sceneStorage.js` est le bon modèle (index + un enregistrement par id,
  ZIP via fflate, assets SHA-256).
- Import JSON/ZIP : fusion permissive qui **préserve les clés inconnues** mais **recalcule et écrase**
  les dérivés ; validation minimale (`identity` et `stats` requis).
- Composants réutilisables : `tooltip.js` (action Svelte), `ItemAddPopup`, `PropertyTagSelect`,
  `ActionDiamonds`, `shared/StatTiles`, `shared/CardFace`.

### 1.4 Direction artistique réelle

- **Thème clair actif et sobre** (`theme-light.css`, « no decorative gradients ») : fond blanc,
  encre `#222521`, texte `#50564f`, lignes `#e3e5e1`, accent `--gold` = `#30382f`, rayon 12 px,
  police Inter/système (aucune police embarquée).
- **Codes couleur des caractéristiques** (via `[data-stat]` → `--stat-color` / `--stat-tint`) :
  Force `#b42332`/`#fdf2f3`, Agilité `#187647`/`#f0f8f3`, Esprit `#245bc1`/`#f1f5fd`,
  Social `#7541a7`/`#f7f2fb`. `.skill-group` : liseré haut 2 px de la couleur, `.mastery.trained`.
- **Vocabulaire « jeu »** déjà présent mais réservé aux cartes imprimées (`ability-cards.css`) :
  papier crème `#faf7ef`, filets beiges `#ac9a71`/`#c4b797`, cadre or `#d3bd86`, Georgia, ornement
  `✦`, glyphes d'enseigne ♠ ♥ ♦ ♣, encres `--suit-ink` rouge `#9e2535` / noir `#263a40`.
- Composants : `.button(.primary)`, `.chip(.active)`, `.tabs`, `.data-card`, `.statbox`, `.kv`,
  `.skill-row`, `.empty-state`, `<details>` natifs, `<dialog>` natif, `.section-label`/`.eyebrow`,
  `.cost-formula`, `.capacity-cost`. Pas de tooltip maison côté site (seulement `title=`), un seul
  toast (bestiaire), aucune confirmation.
- **Pictogrammes** : 316 SVG game-icons.net (CC BY 3.0) dans `pictos/gi/`, 14 badges Lucide, rendus
  en masque CSS (`.picto-glyph` + `--src` + `--c`), donc recolorables et compatibles avec des états.
  Choisis automatiquement par CLIP pour les capacités. **Il n'existe aucun pictogramme attitré aux
  caractéristiques, compétences, types d'action, types de dégâts ou conditions.**
- Palette des enseignes **incohérente** : `app.js` (♠ `#27408b`, ♥ `#b3263a`, ♦ `#c46a0a`,
  ♣ `#1f7a4a`) vs statistiques (♠ `#374440`, ♥ `#a52b42`, ♦ `#8b6413`, ♣ `#187647`).

## 2. Ce qui est réutilisé

| Besoin | Réutilisé |
|---|---|
| Chaîne de build | Entrée Vite `forge.html` dans `atelier-app`, copiée vers `web/public/forge/` (plugin `standalone-entries`, comme `/combat/`) |
| Navigation | `web/navigation.html` importé tel quel (comme l'Atelier et Combat) ; `forge/` exclu de la réécriture de `navigation.py` |
| Charte | `/styles.css` + `/theme-light.css` : variables, `.button`, `.eyebrow`, `.lede`, `.section-label`, `.empty-state`, `dialog` |
| Format | Fiche vierge et types **générés depuis `cardenveil.domain.sheet`** par `scripts/export_forge_schema.py` → `src/forge/model/rpsheet.contract.json` |

## 3. Architecture (étape A)

```
web/atelier-app/
  forge.html                         entrée Vite
  src/forge/
    main.js, Forge.svelte, forge.css racine : routage (#/ et #/p/<id>), notifications, confirmations
    model/
      rpsheet.contract.json          GÉNÉRÉ — fiche vierge + schéma de types du core
      sheet.js                       createSheet, withDefaults, validateSheet, intOrText
      io.js                          parseImport, serializeSheet, downloadSheet
      records.js                     enregistrement = { id, status, dates, origin, sheet } ; migrateRecord
      portrait.js                    image → data URL réduite (512 px)
    reference/index.js               caractéristiques, 26 races (libellés des règles), sections
    rules/derive.js                  calculs confirmés, sourcés, arrondi inférieur ; derive() / pendingCalculations()
    rules/diagnose.js                diagnostics de création (budget, parité, bornes, malus)
    rules/skills.js, capacities.js, narrative.js, summary.js
    reference/rules.generated.json   GÉNÉRÉ depuis creation.md — races, compétences, aspects, malus
    store/
      repository.js                  interface list/get/put/remove/subscribe ; IndexedDB `cardenveil-forge-v1` ; mémoire
      forgeStore.svelte.js           état central unique + commandes ; sauvegarde différée (500 ms)
    ui/                              composants sans règle métier
      CharacterList, CharacterRow, CharacterEditor, SectionShell, Portrait, ConfirmDialog
      Field (saisie typée selon le contrat)
      sections/ Identity, Stats, Derived, Skills, Traits, Totem, Equipment, Narrative, Summary
  tests/forge-model.test.js          node:test — modèle, import/export, statuts, dépôt
  tests/forge-rules.test.js          node:test — formules, arrondis, maîtrises, races, capacités, aspects, synthèse
  tests/forge-browser.mjs            Chrome — parcours complet + captures dans .tmp/
  tests/fixtures/forge/*.rpsheet.json
tests/test_forge_schema.py           contrat à jour ; fiche vierge et fixtures chargeables par le core
```

### 3.1 Enregistrement local

```jsonc
{
  "recordVersion": 1,
  "id": "r-mj3k2x-…",          // identifiant local, distinct de sheet.id
  "status": "draft",           // "draft" | "validated"
  "createdAt": "…", "updatedAt": "…", "validatedAt": null,
  "origin": { "type": "new" | "import" | "duplicate", "fileName"?: "…", "from"?: "r-…" },
  "sheet": { /* rpsheet schemaVersion 1, exporté tel quel */ }
}
```

- `sheet.id` est fixé à la création (`<slug>-<6 car.>`) et ne change pas au renommage, car il sert aux
  chemins `/assets/<id>/` des archives. Une duplication reçoit un nouveau `sheet.id`.
- `migrateRecord` est le point d'entrée des migrations futures ; un enregistrement d'une version plus
  récente s'ouvre en lecture seule.

### 3.2 Import et export

- **Import** :
  - Accepte une fiche rpsheet, ou une liste de fiches (ex. `data/characters.json`).
  - Les clés propres au catalogue du site (`catalog`, `download`, `printUrl`, `pageUrl`) sont retirées,
    avec une notification.
  - Une fiche dont les types seraient refusés par le core est refusée, avec des messages par champ.
  - Une clé inconnue est **conservée** et signalée.
  - Les champs absents sont complétés avec les valeurs par défaut du core.
- **Export** : la fiche telle quelle (`<nom>.rpsheet.json`, indentation 2). Import → export → import
  est sans perte (testé sur la fiche de démonstration et sur des clés inconnues).
- Portrait : les chemins `/assets/...` des fiches publiées sont conservés ; une image importée est
  stockée en data URL (WebP, 512 px), pour que le JSON reste autonome.

### 3.3 Prochaines couches (étape C et au-delà)

- `rules/availability.js` : `isAvailable(option, sheet) → { ok, reasons[] }`, pour l'élicitation.
- Provenance (race, équipement, Totem, progression, manuel) : rpsheet ne sait pas l'exprimer. Elle
  sera calculée à l'affichage à partir des référentiels, ou stockée dans l'enregistrement local, à
  décider à l'étape C.

## 4. Ambiguïtés de règles relevées

| # | Sujet | Contradiction | Conséquence v1 |
|---|---|---|---|
| A0 | Description générale | Pas de champ dédié dans la fiche | **Tranché** : facultative, dans `notes` |
| A1 | Mouvement | ceil dans `confirmed-sheet-formulas.md` vs floor dans les règles | **Tranché** : `5 + ⌊AGI ÷ 2⌋` ; tout arrondi est inférieur (doc et script corrigés) |
| A2 | PV max | 60 + 5×FO vs 35 + 2×FO (rulebook) | **Tranché** : 60 + 5×FO, rulebook mis à jour |
| A3 | Moment des malus | l.22 : « durant la première session » vs l.459 : « à la fin de la création » | Section malus : saisie manuelle |
| A4 | Gnome | Malus de Force « à partir de 4 » : sans effet puisque les stats sont paires à la création | À clarifier |
| A5 | Compétences | « 4 compétences » = maîtrises ? plafond avec mod ≤ 0 ? Demi-Elfe ? | **Tranché** : 4 maîtrises, plafond = mod (≤ 0 → aucune), maîtrises raciales hors plafond |
| A6 | Nature-Survie | Une compétence dans les règles, deux clés `survie` + `nature` (héritée) dans la fiche | Affiche `survie`, conserve `nature` si présente |
| A7 | Aspects | Règle : 4 aspects au total parmi 8 ; fiche : 8 champs | **Tranché** : 4 parmi 8, un aspect est choisi s'il est renseigné |
| A8 | Archétype | Totem (10 archétypes), `classVocabulary` du catalogue, tags non validés | **Tranché** : ignoré, métadonnée éditoriale |
| A9 | Origine | Absente des règles et de la fiche | Non proposée (aucun champ rpsheet) |
| A10 | Niveau | Pas de niveau en Aventure simple ; niveau = 1 + ⌊XP/5⌋ en Campagne (variante en conception) ; données : `""`, 0, 1, 3 | Champ manuel, aucun budget lié |
| A11 | Capacités connues | ⌊ESP/2⌋ + 1 vs ⌈ESP/2⌉ | **Tranché** : ⌊ESP ÷ 2⌋ + 1 |
| A12 | Seuils | `seuilSauvegarde` sans formule ; arrondi de `seuilMiss` ouvert | Saisie manuelle |
| A13 | Tokens | max(0, 1 + mod) + bonus raciaux | Calcul de base ; Humain +2 en Social via le bouton des bonus raciaux |
| A14 | Talismans | Aucun emplacement dans la fiche | Objet d'inventaire (types de l'Atelier : Arme, Équipement, Consommable, Divers) |
| A15 | Types d'action | PJ : Action / Bonus / Réaction + enseigne de coût ; Assaut/Manœuvre (rouge/noir, 2/5/9) n'existent que dans le bestiaire | Ne pas les proposer aux PJ sans confirmation |
| A16 | Couleurs des enseignes | Deux palettes dans le site | En retenir une à l'étape C |
| A17 | Bonus de compétence | `skills.*.bonus` incohérent dans ~77 % des fiches | Affiché « saisi », avec le calcul à côté |

## 5. Découpage

**Étape A — Fondations (faite)**

- Route `/forge/`, lien de navigation, entrée Vite.
- Contrat généré depuis le core, validateur structurel, import et export rpsheet.
- Dépôt IndexedDB derrière une interface, sauvegarde automatique, synchronisation entre onglets.
- Liste brouillons/validés : créer, modifier, renommer, dupliquer, supprimer (avec confirmation),
  importer (bouton ou glisser-déposer), exporter, valider, repasser en brouillon.
- Éditeur : bandeau collant (statut, état d'enregistrement, actions), sommaire, 9 sections repliables.
  L'Identité est éditable, portrait compris. Les autres sections affichent ce que la fiche contient
  déjà. Un personnage validé est en lecture seule.

**Étape B — Caractéristiques et statistiques dérivées (faite)**

- `rules/derive.js` : 12 calculs sourcés.
  - PV max, Mouvement, Initiative, Perception passive.
  - Seuil de miss, Volonté, Canalisation, Capacités connues.
  - Tokens × 4.
- `derive()` compare chaque calcul à la valeur de la fiche : conforme, différent, vide ou impossible.
  Rien n'est écrit sans action de l'utilisateur : bouton par ligne, « Appliquer les N calculs »,
  « Annuler la dernière application ».
- `rules/diagnose.js` : budget de 52, parité, bornes 0–18 et nombre de malus (1 par tranche de
  2 points sous 6). Ces diagnostics sont informatifs et jamais bloquants, car un personnage de
  campagne peut s'en écarter.
- Interface : tuiles colorées par caractéristique (pas de 2, saisie directe, modificateur ƒ), barre de
  répartition, lignes ✎ / ƒ. Les champs sans formule (seuil de sauvegarde, défense, état) sont saisis
  à la main.
- Description facultative dans Identité (`notes`).
- Non appliqués : les bonus raciaux (Nain, Centaure, Humain…). Ils seront rattachés à la race à
  l'étape C.

**Étape C — Construction (faite)**

- **Référentiel généré depuis les règles** : `scripts/export_forge_reference.py` lit `creation.md` et
  produit `reference/rules.generated.json`. Il contient les 26 races et leurs traits, les 16
  compétences (description et usage en combat), les 8 aspects et les tables de malus. Un test
  vérifie qu'il est à jour.
- **Effets chiffrés des races**, décrits à la main dans `reference/index.js` (`RACE_MECHANICS`) :
  - Nain : PV +2 × Force.
  - Humain : tokens de Social +2, et +2 maîtrises.
  - Demi-Elfe : +1 maîtrise.
  - Haut-Elfe : +1 capacité connue.
  - Centaure : mouvement × 1,5, arrondi inférieur.
  - Résistances et vulnérabilités, affichées seulement.
  - `matchRace` reconnaît les orthographes des fiches publiées (« Tiffelin », « Haut Elfe »,
    « Demi Orc »…), et une précision ajoutée après le nom (« Drakéide foudre »). Il refuse les cas
    ambigus (« Cochon Nain », « Orque »).
- **Règles** :
  - `rules/skills.js` (`skillReport`, `canTrain`, avec la raison d'indisponibilité) ;
  - `rules/capacities.js` (réduction d'incantation = caractéristique − 10, coût total, limite) ;
  - `rules/narrative.js` (4 aspects sur 8) ;
  - `rules/summary.js` (liste de contrôle, écarts) ;
  - `derive()` calcule aussi les 16 bonus de compétence. Il signale l'état « conforme, bonus racial
    inclus » ; `racialCalculations()` alimente le bouton.
- **Saisie typée** : `coerce(path, valeur)` lit le type exigé par le core dans le contrat. Le composant
  `Field` l'utilise partout, et une saisie impossible (texte dans un entier) est signalée sans être
  enregistrée. Les éléments vierges des listes (capacité, arme, objet…) sont générés depuis le core
  (`contract.items`).
- **Sections** :
  - Compétences : maîtrises activables, états actif, inactif et indisponible avec la raison.
  - Race, traits et passifs : traits des règles, défenses, bonus raciaux, traits spéciaux et feats de
    la fiche, tables de malus.
  - Totem et capacités : capacités repliables, enseigne, coût ƒ, réordonnancement ; maîtrises
    élémentaires.
  - Équipement : armes, 7 pièces, inventaire, or et rations, maîtrises d'armes.
  - Aspects narratifs : Background, Goal, Bonds ; 4 aspects sur 8, le 5e est indisponible.
  - Synthèse : résumé, liste à compléter, écarts aux règles, Exporter, Valider.
  - Le sommaire indique l'avancement de chaque section.
- **Vérifié** : une fiche entièrement construite dans le navigateur est chargée sans erreur par
  `cardenveil-core`. Elle est conservée comme fixture (`forge-built.rpsheet.json`).

**Étape D — Synchronisation (faite)**

- `rules/sync.js` : `synchronization(sheet)` calcule tout ce que « Synchroniser » écrirait, dans
  l'ordre : calculs de base, puis bonus raciaux (qui les remplacent), puis coûts des capacités
  (incantation d'abord, total ensuite). `syncSkillBonuses` est appliqué par le store après chaque
  modification, via un crochet `normalize` injecté : le store ne contient aucune règle.
- Une valeur d'équipement en texte libre (« +1 contre le feu ») n'est jamais additionnée : le calcul
  devient « impossible » plutôt que faux.

**Étape E — Import dans un personnage existant (faite)**

- Bouton « Importer » du bandeau de l'éditeur (brouillons). Trois priorités (`model/merge.js`) :
  - **Priorité au JSON** : les valeurs du JSON écrasent celles de la fiche ; ce que le JSON laisse
    vide est conservé.
  - **Remplacer entièrement** : la fiche devient le JSON.
  - **Priorité à l'existant** : le JSON complète seulement les champs vides.
- Règles de fusion :
  - Les objets sont fusionnés champ par champ, les listes (capacités, armes…) comme un tout.
  - Un champ vide est absent, `null`, du texte vide ou une liste vide. `0` et `false` sont des
    valeurs.
  - Les métadonnées (`id`, dates) restent celles du personnage, sauf en remplacement.
  - Seul le contenu réel du fichier est fusionné : les valeurs par défaut ajoutées pour compléter un
    JSON partiel n'écrasent jamais rien.
- La fenêtre affiche le nombre de champs touchés par chaque priorité et l'aperçu avant → après.
  L'import est annulable depuis la notification.

**Étape F — Refonte demandée le 18 décembre 2026 (faite)**

- **Compacité** : feuille de style réécrite, espacements et tailles réduits partout ; emphase en
  gras plus visible (`strong` 700).
- **Modes Aventure / Campagne** (`record.mode`, local) : Aventure est le socle ; Campagne reste
  grisé « bientôt ». En Aventure, les axes de progression, maîtrises d'armes et de couleurs, éveils
  et réductions de coût correspondantes ne sont pas affichés (les données restent dans la fiche).
  Les feats restent.
- **Tutoriel** (case à cocher dans le bandeau, préférence du navigateur) : un panneau sobre des
  étapes de création en tête, un encart d'explication par section, des aides sous certains champs,
  et un conseil au-dessus de chaque capacité générée. Décoché, les affichages existants restent.
- **Statistiques dérivées** : ne montre plus les valeurs de jeu (PV actuels/temporaires, fatigue,
  mort, seuils, bonus d'attaque). La notion d'inspiration n'existe pas : jamais affichée. Le seuil
  de miss est retiré des calculs de création.
- **Race** : fiche de race illustrée (image carrée, nom en gras, défenses, bonus chiffrés) ; un
  sélecteur à part affiche les 26 races avec leur illustration (`RacePicker`). Les illustrations
  viennent du manifeste des règles (`/assets/rules/…`).
- **Équipement comme dans l'Atelier** (`rules/equipment.js`, `ItemPicker`) : catalogue des règles →
  formulaire prérempli → « Ajouter au sac » / « Ajouter et équiper » ; mains et pièces ; sac avec
  Équiper / Main secondaire / Modifier / Jeter. Tout reste dans le format rpsheet : `inventoryItems`
  (+ `slot`), `weapons` (ligne d'attaque), `equipment.<slot>` recopié. La **parade** devient
  calculable : déflexion + garde (dés ÷ 2 des armes de mêlée en main) + modificateur (Agilité ;
  Force avec bouclier ; Force + Agilité avec une épée droite). Règles identiques à l'Atelier, y
  compris « Lancer » traité comme arme de jet pour la garde.
- **Capacités** : éditeur compact ; illustration par **image importée** ou **pictogramme** choisi
  parmi les 316 du site, recherche par mot-clé FR/EN, couleur modifiable (`PictoPicker`). Le
  pictogramme coloré est enregistré en SVG data URL dans `image`, avec son identifiant pour être
  réédité.
- **Modèles de capacités** (`reference/capacityTemplates.js`, `scripts/export_forge_capacity_bank.py`) :
  20 archétypes « fluides » (4 simples, 12 doubles ordonnés, 4 triples équilibrés) détectés par un
  écart ≥ 4 entre caractéristiques, 8 modèles abstraits par archétype (2 ♦ 2 ♣ 2 ♥ 2 ♠, ≥ 2 bonus
  actions, ≥ 1 réaction, contrôle dur, concentration, réaction protectrice, mobilité, renforcement,
  signature liée au Totem). Coûts par défaut = médianes de la banque des 554 capacités publiées
  (couleur × type d'action) ; incantation = caractéristique principale/secondaire de l'archétype ;
  pictogramme par défaut par genre. Bouton « Générer 8 modèles ».
- **Aspects narratifs** : le champ Bonds n'est plus proposé (la clé `liens` est conservée).
- Scripts générateurs : `export_forge_reference.py` (races + images), `export_forge_pictos.py`,
  `export_forge_capacity_bank.py` ; tests `test_forge_schema.py` vérifient qu'ils sont à jour.

**Étape G — Forge des créatures (faite)**

- Même page (`/forge/`), onglet **Créatures** (`#/creatures`, éditeur `#/c/<id>`) ; les
  enregistrements portent `kind: 'character' | 'creature'`. Format : le JSON natif
  **`cardenveil-npc`** du bestiaire et du tracker Initiative. `model/npc.js` reprend la fiche
  vierge, les règles de tier et les codes de capacité du tracker (`CardenveilNpc.ts`) ; un test les
  compare au module compilé du tracker.
- `scripts/export_forge_creature_bank.py` analyse les 347 créatures publiées : médianes par tier
  (PV, armure, mouvement, seuils, pioche, ruptures, ressources, nombre de capacités, DC), codes par
  tier, dégâts médians par code × mode, vocabulaires réels (types de dégâts, résistances, tailles,
  types, déplacements, sens, propriétés, compétences de sauvegarde, effets, déclencheurs), exemples.
- `rules/npc.js` : suggestions (règles : initiative 2 × mod. Agilité, mouvement 5 + ⌊Agi ÷ 2⌋,
  seuil de miss, perception ; tier : ressources, ruptures, pioche ; banque : PV, armure, seuil de
  critique, zone, niveau), « Synchroniser » pour les champs vides et les règles, normalisation
  (identifiants d'armes, miroir `equipment.armes`, coût et couleur selon le code, `resourceCost`
  selon l'usage), diagnostics = avertissements du tracker + armure 0–5 + réaction sans déclencheur.
- Huit sections : Identité (tier, type, taille, portrait image ou pictogramme), Caractéristiques
  (médianes du tier, profil dominant), Profil de combat, Défenses et compétences (listes à puces avec
  vocabulaire du bestiaire), Armes et équipement (catalogue des règles ou arme naturelle),
  Traits / directive / phases / Totem (T4+), Capacités (code AT/R/N avec badge, usage, dégâts DB/VB,
  sauvegarde, déclencheur, portée, pictogramme), Synthèse (liste de contrôle, avertissements, export).
- **Modèles** (`reference/creatureTemplates.js`) : 14 genres ordonnés par tier minimal ; le tier
  retient 2 / 4 / 7 / 10 / 14 / 13 modèles (médianes du bestiaire) ; la caractéristique dominante
  nuance les textes et choisit la compétence de sauvegarde ; dégâts et DC = médianes publiées ;
  pictogramme par genre. Une créature générée passe le tracker sans avertissement (testé).
- Tutoriel : encart par section et conseils par modèle, texte tiré de « Encounter creation »
  (structure, paliers, bonus action = auto-attaque, réactions, légendaires, formule (N × Mod) d6,
  MISS/CRIT, équilibrage : économie d'action, DPR, PV effectifs, conditions).

**Étape H — Profil abstrait et équilibrage des créatures (faite)**

- Source : « Règles de conversion des PNJ » (guide fourni le 18 décembre 2026). `rules/balance.js`.
- Section **Profil abstrait** : équivalent joueurs, budget de vitalité, régénération par round,
  réduction générale (fraction, rounds), budgets unitaires en d6 par Action / Bonus Action / Réaction
  (`abstract.budgetOffensif`, le même objet que le tracker, qui calcule le global avec la même
  formule A × bA + BA × bBA + 0,5 × R × bR).
- Caractéristiques : budget 45 + niveau, chaque caractéristique entre 6 et 24 (diagnostics).
  Mouvement de référence 10 m. Armure 0–8. Seuil de Miss 10+ → 1, 8–9 → 2, 6–7 → 3.
- PV : budget de vitalité − ½ × (3 rounds × régénération) − ½ × (50 × équivalent PJ × fraction ×
  rounds). Suggestion ƒ dans le Profil de combat dès que le budget de vitalité est renseigné.
- Capacités : champ **nature** (dégâts purs 100 %, dégâts et contrôle léger 50 %, contrôle lourd 0 %,
  protection, soin = coût double, utilitaire). Budget = budget unitaire de la ressource ×
  multiplicateur du code (AT 0,75 ; rang 1 ×1 ; rang 2 ×1,3 ; rang 3 ×1,6) × part offensive.
  VB : entier de d6 le plus proche. DB : espérance réelle d'un jet (dé, modificateur = mod. + bonus,
  Miss, explosions répétées, Finesse) ÷ 3,5, puis multiple de 0,5 DB par excès léger. DC = valeur de
  la caractéristique associée. Catégorie attendue : dégâts → R, contrôle lourd / protection /
  utilitaire → N, contrôle léger → R en Action, N en Bonus Action (information, pas blocage).
- Bouton **« Équilibrer (N) »** : écrit en une fois les dégâts suggérés (première composante) et les
  DC ; annulable. Ligne ƒ par capacité avec le détail du calcul et un ↻ unitaire.
- Les modèles portent désormais leur nature et un DC égal à la caractéristique d'incantation.
- Terminologie : le guide nomme R « Manœuvre » et N « Assault » ; le site et le tracker affichent
  R = Assaut (rouge, dégâts) et N = Manœuvre (noir, contrôle). Les codes et leur sens sont identiques ;
  la Forge garde les libellés du site. Non chiffrés par le guide, donc non implémentés : table
  CA → Armure, minima de ruptures par rang, facteur ÷4 des résistances ciblées, valorisation des
  invocations et effets persistants.

**Hors périmètre / suite possible**

- Parade calculée à partir de l'arme en main (il faudrait un champ « équipée » dans le format rpsheet).
- Prérequis et moteur d'élicitation au-delà des maîtrises.
- Version EN, import ZIP, passage direct vers l'Atelier.
- Comptes et synchronisation distante.
