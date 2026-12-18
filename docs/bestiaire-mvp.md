# Bestiaire Cardenveil — MVP présentation

## Lancer la démo (local)

```powershell
py -3.11 -X utf8 web\build.py                 # site + 48 fiches PNJ
cd web\initiative-app; npm run build:cardenveil; cd ..\..
py -m http.server 8000 --directory web\public
```

Ouvrir `http://127.0.0.1:8000/bestiaire/`.

## Scénario de démo

1. Bestiaire : filtrer par rang (Sbire → Calamité), rechercher « gobelin ».
2. Cliquer « + » sur Gobelin (×2), Troll, Dragon bleu adulte : la barre « Rencontre » se remplit.
3. Ouvrir une fiche (Dragon bleu adulte) : stats FOR/AGI/ESP/SOC, PV, Armure, A/BA/R, Pioche, ruptures, capacités AT / R (rouge) / N (noir).
4. « Ouvrir dans Initiative » : les créatures arrivent dans le tracker (`/initiative/?pnj=gobelin:2,troll,dragon-bleu-adulte`).
5. « Ajouter des combattants » → filtre PJ → Mimyr (PJ réel).
6. Modifier les PV d'un gobelin : l'autre reste à 42/42, la fiche de référence est intacte. Recharger : le combat est conservé.

## Décisions

- **PJ (P0)** : les 69 PJ de `Final/*.zip` étaient déjà publiés pour Initiative (`/initiative/data/cardenveil-characters/`) avec la source complète attachée. Aucun nouveau format : un test Jest valide les 69 (PV, stats, Miss, mouvement, capacités, source intacte, ajout au combat).
- **PNJ** : `web/bestiaire_pages.py` convertit les 48 exports Improved Initiative 3.16.2 vers le format natif `cardenveil-npc` déjà consommé par le tracker. Les originaux ne sont pas modifiés ; ils sont aussi republiés tels quels (`/data/bestiaire/improved-initiative/`).
- Les armes stockent `bonusDegats = bonus total − Mod(caractéristique)`, car le tracker ajoute le modificateur.
- Coûts des capacités alignés sur le guide de conversion (2 / 5 / 9) dans `common/CardenveilNpc.ts` (ancien 4 / 9 / 14).
- Pages bestiaire générées en HTML statique avec les classes du catalogue PJ (cartes, stats colorées, boutons) ; données embarquées, aucune requête réseau nécessaire.
- Illustrations : URL 5e-bits utilisées en lien distant uniquement (droits non vérifiés, pas de copie locale). Secours local (initiale + type) sur le site et icône dans Initiative si l'image échoue.
- Le profil abstrait et les écarts de conversion sont dans un panneau MJ replié.

## Limites connues

- Le tracker applique un barème de rang plus ancien que les conversions V0.1 : il affiche des avertissements (ressources, pioche, ruptures, codes accessibles) sans rien bloquer. Valeurs V0.1 conservées.
- Les PJ sans armure/parade renseignée apparaissent à 0 dans le tracker (comportement existant de l'importeur PJ).
- Import réel dans Improved Initiative d'origine non testé (structure seulement).
- P3 (286 créatures restantes) non lancé : `convert.py --all` reste à exécuter après la présentation.

## Tests

- `py -3.11 -m pytest tests/test_bestiaire_pages.py tests/test_bestiaire_browser.py`
- `cd web/initiative-app; npx jest --config client/jest.config.js client/Importers`
- `node scripts/smoke-bestiaire.cjs http://127.0.0.1:8000` (parcours complet dans Chrome, hors ligne)

## Aventures traduites (local uniquement)

- Traduction : `PDF traduction/Les secrets du phare de Skyhorn.md` et `.pdf` (PDF imprimé depuis la page du site).
- Créatures : `py -3.11 -X utf8 "PDF traduction/skyhorn_bestiaire.py"` convertit les anguillins, le requin chasseur et le voyou avec le convertisseur V0.1 ; sortie dans `web/bestiaire/aventures/skyhorn/`.
- Page : `web/aventures_pages.py` génère `/aventures/` au build (sommaire, cartes allégées, liens vers le bestiaire, rencontres prêtes pour Initiative).
- `.gitignore` exclut `PDF traduction/`, `web/public/aventures/` et `web/bestiaire/aventures/` : contenu commercial, jamais déployé.
