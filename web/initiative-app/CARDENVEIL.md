# Improved Initiative dans Cardenveil

## Lancement et tests

La version intégrée au site est maintenue ici, dans `web/initiative-app`.
Depuis la racine du dépôt, `web\site.cmd preview` compile puis lance le site
sans exécuter les tests. `web\site.cmd test-initiative` lance uniquement les
tests Jest (client et serveur). Les tests restent exécutés dans le build CI.

Pour vérifier le site statique déjà lancé dans Chrome :
`npm run test:static -- chrome http://127.0.0.1:8000/initiative/`
depuis ce dossier. Ce contrôle couvre notamment la sélection, la dépense
des actions, l'éditeur et la vue joueurs. `npm run test:e2e` couvre la version
Express avec son propre serveur de test.

Le thème intégré reprend `/theme-light.css` et est complété par
`public/cardenveil-theme.css`. Après une modification, exécuter
`npm run build:cardenveil` pour régénérer `web/public/initiative`.

La fiche affiche Force, Agilité, Esprit et Social sur une ligne. Cliquer sur
un modificateur lance le d20 via le parseur natif `Dice.RollDiceExpression`.
Les formules reconnues dans les descriptions sont cliquables elles aussi ;
les capacités acceptent aussi les alias `FOR`, `AGI`, `ESP` et `SOC`.
Le choix « Affichage des jets de dés », dans **Paramètres → Options**, est mémorisé localement : résultat simple
Improved Initiative ou dés animés de l'Atelier dans la page Initiative.
L'animation affiche le résultat déjà calculé, sans effectuer un second tirage.

Les quatre compteurs d'action restent visibles et se rechargent ensemble au
début du combat puis au changement de round global. L'arrivée du tour d'un
combattant conserve ses dépenses. Les capacités configurées avec une recharge
« par tour » gardent ce fonctionnement. Fermer une fiche retire sa colonne ;
sélectionner un combattant l'ouvre à nouveau.

Les actions légendaires et les ruptures sont sous les quatre petits compteurs.
Les réactions légendaires sont retirées de l'interface. La colonne bouclier
affiche l'armure passive ; la pastille ronde devant le nom ouvre le sélecteur
de couleur. L'armure n'est transmise à la vue joueurs que si elle est révélée.

Dans l'Atelier, le bouton rond **Initiative**, à gauche sous la navigation,
ouvre et ferme la vue joueurs intégrée. Le panneau s'ouvre à sa droite, du côté
gauche de la page, comme les autres outils flottants. Le réglage existe aussi
dans **Options d'affichage**. L'overlay est redimensionnable en hauteur, réductible et
refermable ; il suit la rencontre locale du même navigateur et de la même
adresse de site. Il utilise les données publiques de la vue joueurs.

## Créatures pour tester l'interface

Dans **Créatures → Templates Cardenveil**, trois modèles « Parcours interface »
complètent les cinq créatures existantes :

| Créature | Parcours à tester |
| --- | --- |
| Sentinelle prismatique | Armure 4, parade, déflexion, PV temporaires, actions/bonus/réaction, charges, effets visibles, jets textuels positifs et négatifs. |
| Tisseuse des brumes | Deux actions par round, zones et sauvegardes, dés explosifs, avantage/désavantage, usages par tour/round, concentration, déclencheur au round 3, effet privé. |
| Hydre des éclats | Armure 6, réserves légendaires, ruptures, coûts multiples, usages manuels, phases à 50 % de PV et au round 4, événement MJ au round 3. |

Cliquer les formules numériques des traits ou descriptions (`1d20 + 4`,
`1d8 - 2`, `1d6!6+1`), puis comparer avec les boutons de capacité qui
consomment aussi les actions et ressources. Avancer le round ou modifier
les PV pour tester les déclencheurs.

## Suivi de session Cardenveil

- historique de 100 snapshots avec Annuler/Rétablir (`Ctrl+Z`, `Ctrl+Y`) ;
- restauration des PV, effets, ressources, ordre, phases et combattants ;
- ordre libre des PJ pendant la phase joueurs et suivi des combattants ayant agi ;
- initiative PNJ lancée au début de la rencontre puis conservée comme référence ;
- sauvegardes de groupe avec résultat individuel détaillé dans le journal ;
- suivi manuel assisté des tokens, de la pioche, de la main, des cartes
  cristallisées, utilisées et défaussées ;
- détection des événements de boss par seuil de PV, round, mort d’un allié ou
  condition, avec confirmation MJ obligatoire.
- masquage joueur indépendant du nom, des PV, caractéristiques, capacités et effets ;
- ressources personnalisées éditables, dépenses normales ou anticipées ;
- consommation automatique des actions, réserves, ressources et usages lors
  du lancement d’une capacité ;
- journal détaillé des capacités lancées : dés bruts et retenus, critiques
  successifs, modificateur, avantage et total ;
- recharge explicite des usages limités au tour effectif, au round, au début
  de la rencontre ou uniquement sur intervention manuelle ;
- avantage et désavantage PNJ par jets complets, avec annulation mutuelle et
  conservation explicite du meilleur ou du pire résultat ;
- déclencheurs de capacités actifs par round, seuil de PV et condition, avec
  validation MJ explicite pour les déclencheurs événementiels ;
- calcul effectif `formule + N × modificateur de caractéristique + bonus fixe`,
  avec choix explicite de l'arrondi dans les paramètres ;
- versions, lignées, modèles et dix révisions restaurables par fiche ;
- estimation P2 détaillée : burst T1–T4, EAL, PV effectifs, durée à 80 % et
  suggestions d’ajustement.
- français par défaut, catalogue de commandes FR/EN et choix de langue
  persistant dans les paramètres (appliqué au rechargement suivant).

Cette application est un port direct du dépôt MIT Improved Initiative,
version 3.17.4. Le cœur fonctionnel d'origine est conservé : bibliothèques,
rencontres, initiative et rounds, PV, conditions, réactions, sorts, éditeur de
statblocks, import/export JSON, sauvegardes et vue joueurs.

Les personnages restent entièrement génériques. Aucun personnage Cardenveil
n'est préchargé ou injecté. Le format accepté est la structure JSON native
d'Improved Initiative, accessible depuis l'éditeur JSON et les outils
d'import/export des données locales.

## Adaptations Cardenveil

- sortie statique dans `web/public/initiative` ;
- thème blanc et gris-vert, typographie et navigation harmonisés avec le site ;
- vue joueurs synchronisée entre onglets par `BroadcastChannel` et
  `localStorage`, sans serveur Socket.IO ;
- persistance locale via les mécanismes natifs d'Improved Initiative ;
- routes de compte, Patreon et synchronisation cloud désactivées dans le build
  statique ; le code serveur original reste présent dans le dépôt.

## Commandes

```powershell
npm ci
npm test
npm run build:cardenveil
node scripts/smoke-cardenveil.cjs
```

Le build global Cardenveil et Cloudflare appellent automatiquement
`npm run build:cardenveil`.

## Adaptation métier Cardenveil

Le clone contient maintenant une extension versionnée `cardenveil-creature`
dans chaque statblock concerné. Elle couvre les quatre caractéristiques,
compétences, PV temporaires, Armure, Parade, AC de compatibilité, seuils
MISS/CRIT, ressources légendaires, économie d'actions, effets et capacités
T1–T4.

Fonctionnalités intégrées :

- création et édition structurée des créatures Cardenveil ;
- import d'une fiche JSON, de `characters.json` ou d'un ZIP avec images ;
- export JSON versionné et ZIP autonome ;
- phases MJ/Joueurs, initiatives PNJ et PJ placés en fin de liste ;
- tours effectifs, déblocage T1–T4 et test de disponibilité DC 10 ;
- dés explosifs, MISS/CRIT PNJ et avantages à jets multiples ;
- mitigation Parade → Armure, résistances, immunités et vulnérabilités ;
- Déflexion éditable et mitigation détaillée Parade → Armure → Déflexion,
  avec ventilation des PV temporaires et des PV réellement perdus ;
- résolution multi-cible individualisée et comparaison insensible à la casse
  des types de dégâts ;
- conditions Cardenveil et durées liées aux tours ;
- estimation non prescriptive de l'équilibrage ;
- paramètres explicites pour les arbitrages de règles non résolus.

Le fichier `common/CardenveilCreature.ts` constitue la référence du schéma
TypeScript. Le JSON Cardenveil original d'un PJ reste attaché à l'import afin
de ne perdre aucun champ (`identity`, `skills`, `resources`, `capacities`,
`totem`, `narrative`, etc.).
