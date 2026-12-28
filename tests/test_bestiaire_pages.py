"""The 48 editorial NPC statblocks must convert to the native `cardenveil-npc` contract without loss."""

import importlib
import json
import math
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PASSATION = ROOT / "StatBlocGeneration" / "Cardenveil_Passation_Codex"
SOURCE = PASSATION / "02_bestiaire_et_convertisseur" / "sortie"
IMAGES = PASSATION / "03_images" / "images_48.json"
RANK_TIERS = {"Minion": 1, "Minor": 2, "Common": 3, "Major": 4, "Boss": 5, "Calamity": 6}
COSTS = {"AT": 0, "R1": 2, "N1": 2, "R2": 5, "N2": 5, "R3": 9, "N3": 9}

pytestmark = pytest.mark.skipif(not SOURCE.is_dir(), reason="Passation bestiary not extracted")


@pytest.fixture(scope="module")
def module():
    """Import the generator from the web folder like the build does."""
    import sys
    sys.path.insert(0, str(ROOT / "web"))
    return importlib.import_module("bestiaire_pages")


@pytest.fixture(scope="module")
def bestiary(module):
    """Convert the whole corpus once; every test below reads the same result."""
    return module.load_bestiary(SOURCE, IMAGES)


def test_all_48_creatures_convert_with_stable_ids_and_ranks(bestiary):
    """Every index entry yields one creature whose identifier is its original file name."""
    index = {Path(item["file"]).stem: item for item in json.loads((SOURCE / "index.json").read_text(encoding="utf-8"))}
    assert len(bestiary) == len(index) == 48
    ids = [npc["id"] for npc, _, _ in bestiary]
    assert len(set(ids)) == 48 and set(ids) == set(index)
    for npc, entry, original in bestiary:
        source = index[npc["id"]]
        assert npc["templateId"] == "cardenveil-npc" and npc["schemaVersion"] == 1
        assert npc["identity"]["nom"] == source["name"] == entry["nom"]
        assert npc["identity"]["tier"] == RANK_TIERS[source["rank"]] == entry["tier"]
        assert npc["identity"]["niveau"] == source["level"]
        assert npc["derived"]["pvMax"] == source["final_hp"] == original["HP"]["Value"]
        assert npc["defense"]["armure"] == source["armor"] == original["AC"]["Value"]
        assert npc["abstract"]["budgetOffensif"]["global"] == source["offensive_budget_d6"]
        assert npc["abstract"]["budgetVitalite"] == source["initial_vitality"]
        assert npc["source"]["statut"] == "CONVERSION ÉDITORIALE V0.1"


def test_characteristics_and_derived_values_are_copied_not_recomputed(bestiary):
    """FOR/AGI/ESP/SOC come from Str/Dex/Int/Cha; thresholds and resources from the traits."""
    for npc, _, original in bestiary:
        abilities = original["Abilities"]
        assert npc["stats"] == {"force": abilities["Str"], "agilite": abilities["Dex"],
                                "esprit": abilities["Int"], "social": abilities["Cha"]}
        traits = {trait["Name"]: trait["Content"] for trait in original["Traits"]}
        assert npc["derived"]["seuilMiss"] == int(traits["Seuil de Miss"])
        assert npc["derived"]["initiative"] == original["InitiativeModifier"]
        actions, bonus, reactions = (int(part.split()[0]) for part in traits["Ressources"].rstrip(".").split(", "))
        assert npc["resources"] == {"actions": actions, "bonusActions": bonus, "reactions": reactions}
        assert npc["skills"]["maitrisees"] == [skill["Name"] for skill in original["Skills"]]
        assert npc["defense"]["immunites"] == original["DamageImmunities"]
        assert npc["defense"]["immunitesConditions"] == original["ConditionImmunities"]
        assert npc["defense"]["resistancesMajeures"] == original["DamageResistances"]
        assert npc["defense"]["vulnerabilitesMajeures"] == original["DamageVulnerabilities"]
        # The weighted offensive budget check performed by the tracker must hold with the stored units.
        budget = npc["abstract"]["budgetOffensif"]
        weighted = actions * budget["action"] + bonus * budget["bonusAction"] + reactions * budget["reaction"] * 0.5
        assert math.isclose(weighted, budget["global"], abs_tol=0.06), npc["id"]


def test_capacities_keep_categories_costs_and_raw_text(bestiary):
    """AT/R/N codes map to the guide's 0/2/5/9 costs; DB components point at an existing weapon."""
    total = 0
    for npc, _, original in bestiary:
        weapons = {weapon["id"] for weapon in npc["weapons"]}
        expected = sum(len(original[section]) for section in ("Actions", "BonusActions", "Reactions", "LegendaryActions"))
        assert len(npc["capacities"]) == expected
        total += expected
        for capacity in npc["capacities"]:
            assert capacity["cost"]["total"] == COSTS[capacity["code"]]
            assert capacity["cost"]["color"] == (None if capacity["code"] == "AT" else "red" if capacity["code"][0] == "R" else "black")
            assert capacity["usage"] in {"Action", "Bonus Action", "Réaction", "Action légendaire"}
            assert capacity["description"]
            for component in capacity.get("damage", []):
                assert component["mode"] in {"DB", "VB"}
                assert component["value"] > 0
                if component["mode"] == "DB":
                    assert component["weaponId"] in weapons, (npc["id"], capacity["name"])
    assert total == 153


def test_weapon_bonus_excludes_the_characteristic_modifier(bestiary):
    """The export stores the total modifier; the tracker adds Mod(stat) itself, so only X remains."""
    by_id = {npc["id"]: npc for npc, _, _ in bestiary}
    gobelin = by_id["gobelin"]
    cimeterre = next(weapon for weapon in gobelin["weapons"] if weapon["nom"] == "Cimeterre")
    assert cimeterre == {"id": "cimeterre", "nom": "Cimeterre", "de": "d6", "caracteristique": "agilite",
                         "bonusDegats": 2, "bonusTotal": 5, "critique": 6, "typeDegats": ["Tranchant"],
                         "proprietes": ["Finesse", "Fluide"]}
    dragon = by_id["dragon-bleu-adulte"]
    assert dragon["identity"]["tier"] == 5 and dragon["legendaryBreaks"]["nombre"] == 3
    assert dragon["resources"] == {"actions": 4, "bonusActions": 2, "reactions": 2}
    assert dragon["passives"]["pioche"] == 4
    assert "Vol 27 m" in dragon["passives"]["modesDeplacement"]
    breath = next(capacity for capacity in dragon["capacities"] if capacity["name"] == "Souffle de foudre")
    assert breath["code"] == "R3" and breath["damage"] == [{"mode": "VB", "value": 22, "damageType": "Foudre"}]
    assert breath["save"] == {"skill": "Acrobaties", "dc": 24, "effectOnSuccess": "moitié des dégâts"}
    assert breath["zone"].startswith("ligne 27 m")
    reflex = next(capacity for capacity in dragon["capacities"] if capacity["usage"] == "Réaction")
    assert reflex["trigger"].startswith("Quand une créature")
    assert reflex["damage"][0]["weaponId"] == "queue-coup-de-queue-reflexe"


def test_pages_and_data_are_published_with_navigation(tmp_path, module):
    """Catalogue, detail pages, native JSON, untouched originals and the nav entry are all generated."""
    public = tmp_path / "public"
    public.mkdir()
    (public / "index.html").write_text(
        '<header><nav><a href="/atelier/">Atelier</a><a href="/combat/">Combat</a><a href="/initiative/">Initiative</a></nav></header>',
        encoding="utf-8")
    (public / "en").mkdir()
    (public / "en" / "index.html").write_text('<header><nav><a href="/initiative/">Initiative</a></nav></header>', encoding="utf-8")
    entries = module.write_bestiary(public, SOURCE, IMAGES)
    module.integrate_bestiaire_page(public)
    module.integrate_bestiaire_page(public)
    assert len(entries) >= 48  # 48 fiches éditoriales + collection NG + créations locales
    index = json.loads((public / "data/bestiaire/index.json").read_text(encoding="utf-8"))
    assert [item["id"] for item in index] == [item["id"] for item in entries]
    catalogue = (public / "bestiaire/index.html").read_text(encoding="utf-8")
    assert catalogue.count('href="/bestiaire/') >= 48 and 'id="bestiaire-data"' in catalogue
    assert '<a href="/bestiaire/">Bestiaire</a>' in catalogue
    home = (public / "index.html").read_text(encoding="utf-8")
    assert home.count('href="/bestiaire/"') == 1 and 'href="/initiative/"' in home
    assert '<a href="/bestiaire/">Bestiary</a>' in (public / "en/index.html").read_text(encoding="utf-8")
    gobelin = (public / "bestiaire/gobelin/index.html").read_text(encoding="utf-8")
    for fragment in ["<h1>Gobelin</h1>", "Évasion agile", 'data-add="gobelin"', 'href="/initiative/?pnj=gobelin"',
                     'class="code-badge code-n"', "Sbire", "Vision nocturne 20 m", "/data/bestiaire/improved-initiative/gobelin.json"]:
        assert fragment in gobelin, fragment
    native = json.loads((public / "data/bestiaire/gobelin.json").read_text(encoding="utf-8"))
    assert native["templateId"] == "cardenveil-npc" and native["identity"]["nom"] == "Gobelin"
    original = json.loads((public / "data/bestiaire/improved-initiative/gobelin.json").read_text(encoding="utf-8"))
    assert original == json.loads((SOURCE / "01_conversions_editoriales/Minion/gobelin.json").read_text(encoding="utf-8"))
    assert "SRD 5.1" in (public / "data/bestiaire/ATTRIBUTION.txt").read_text(encoding="utf-8")


def test_forge_publications_join_or_replace_without_blocking_the_site(tmp_path, module):
    """Sparse Forge sheets are displayable, updates keep the collection, broken files are skipped."""
    blank = {"templateId": "cardenveil-npc", "schemaVersion": 1, "portrait": None, "totem": None, "narrative": {},
             "identity": {"nom": "Ogre", "niveau": 3, "tier": 2, "taille": "M", "typeCreature": None},
             "stats": {"force": 14, "agilite": 10, "esprit": 8, "social": 6}, "notes": "secret du MJ",
             "derived": {"pvMax": 60, "mouvement": None, "initiative": None, "zoneControle": 1.5, "seuilMiss": 1},
             "defense": {"armure": 0}, "resources": {"actions": None}, "legendaryBreaks": {"nombre": None},
             "weapons": [{"id": "", "nom": "Massue", "de": 8, "caracteristique": "force", "bonusDegats": None},
                         {"id": "", "nom": "", "de": None}],
             "capacities": [{"name": "Coup", "description": "Frappe.", "usage": "Action", "code": "AT",
                             "cost": {"color": None, "total": 0}, "save": None,
                             "damage": [{"mode": "DB", "value": 1, "weaponId": None, "damageType": None}]}],
             "abstract": {"budgetOffensif": {"global": 4, "action": None}}}
    site = module.load_ng()
    target = site[0][0]
    for name, value in {"ogre": blank, target["id"]: blank, "casse": {"identity": []}}.items():
        (tmp_path / f"{name}.json").write_text(json.dumps(value), encoding="utf-8")
    merged = module.apply_illustrations(module.merge_forge(site, tmp_path))
    result = {npc["id"]: npc for npc, _, _ in merged}
    assert len(merged) == len(site) + 1 and "casse" not in result
    assert not result["ogre"].get("sansPdf")
    page = module.detail_body(result["ogre"], module.catalogue_entry(result["ogre"]))
    assert "Massue" in page and "None" not in page and "secret du MJ" not in page
    assert result[target["id"]]["identity"]["nom"] == "Ogre"
    assert result[target["id"]]["identity"]["nomSource"] == target["identity"]["nomSource"]
    assert result[target["id"]]["portrait"]


def test_forge_preparation_shows_on_the_page_but_not_in_the_native_sheet(tmp_path, module):
    """Summary and pictograms come from preparation.json; a renamed capacity gets the default icon."""
    from bestiary_pdf import cards

    npc, entry, original = next(item for item in module.load_ng() if len(item[0]["capacities"]) > 1)
    first, second = npc["capacities"][:2]
    icon = "/pictos/bank/" + sorted((ROOT / "web/public/pictos/bank").glob("*.svg"))[0].name
    source = tmp_path / "preparation.json"
    source.write_text(json.dumps({npc["id"]: {
        "metadata": {"loreSummary": "Une <bête>.", "gameplaySummary": "Elle charge.", "difficulty": 1.5},
        "pictos": {"1": {"name": first["name"], "icon": icon}, "2": {"name": "Ancien nom", "icon": icon}}}}), encoding="utf-8")
    native = json.dumps(original)
    [(ready, card, kept)] = module.apply_preparation([(npc, entry, original)], source)
    page = module.detail_body(ready, card)
    assert "Une &lt;bête&gt;." in page and "Façon de combattre" in page and "1,5 / 5" in page
    assert page.count(icon) == 1 and card["resume"] == "Une <bête>."
    assert card["capacites"][0]["icon"] == icon and card["capacites"][1]["icon"] == module.icon_url(second)
    assert any(block[2] and block[2].name == Path(icon).name for block in cards(ready))
    assert json.dumps(kept) == native and "picto" not in first
