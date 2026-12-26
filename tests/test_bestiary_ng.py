"""Validate the published NG catalogue against the original sheets and the editorial decisions."""
import json
import re
from collections import Counter
from pathlib import Path

import pytest

WEB = Path(__file__).resolve().parents[1] / "web"
NG = WEB / "bestiaire/ng"


def read(name):
    return json.loads((NG / name).read_text("utf8"))


@pytest.fixture
def entries(monkeypatch):
    monkeypatch.syspath_prepend(str(WEB))
    from bestiaire_pages import load_ng

    return {("squelette" if npc["id"] == "squelette-ng" else npc["id"]): (npc, entry, native)
            for npc, entry, native in load_ng()}


def test_catalogue_publishes_225_creatures_and_13_modules(entries):
    catalogue = read("catalogue.json")
    kept = {item["id"]: item for item in catalogue["creatures"]}
    modules = {item["id"] for item in catalogue["sorties"] if item["traitement"] == "MODULE_RENCONTRE"}
    withdrawn = {item["id"] for item in catalogue["sorties"]}
    assert (len(kept), len(modules), len(withdrawn)) == (225, 13, 64)
    assert kept.keys() | withdrawn == {source["id"] for source in read("creatures.json")}
    assert entries.keys() == kept.keys() | modules
    assert len({npc["identity"]["nom"] for npc, _, _ in entries.values()}) == 238
    assert {key for key, (_, entry, _) in entries.items() if "Composant" in entry["nomSource"]} == modules
    assert Counter(str(entries[key][1]["tier"]) for key in kept) == catalogue["distribution"]
    for key, item in kept.items():
        _, entry, native = entries[key]
        assert entry["nom"] == native["identity"]["nom"] == item["nom"] + (" (NG)" if key == "squelette" else "")
        assert entry["tier"] == native["identity"]["tier"] == item["tier"]


def test_modules_keep_their_values_and_every_sheet_has_a_portrait(entries):
    originals = {source["id"]: source for source in read("creatures.json")}
    kept = {item["id"] for item in read("catalogue.json")["creatures"]}
    for key, (_, entry, native) in entries.items():
        if key not in kept:
            for field in originals[key].keys() - {"portrait", "identity", "id", "passives"}:
                assert originals[key][field] == native[field]
        assert entry["portrait"] == native["portrait"]
        assert (WEB / "public" / entry["portrait"].lstrip("/")).is_file()
        for capacity in entry["capacites"]:
            assert (WEB / "public" / capacity["icon"].lstrip("/")).is_file()


def test_balanced_file_is_up_to_date(monkeypatch):
    monkeypatch.syspath_prepend(str(NG))
    import equilibrer

    assert equilibrer.build() == read("equilibre.json")


def test_balancing_rules():
    rules = read("equilibrage.json")
    originals = {source["id"]: source for source in read("creatures.json")}
    for npc in read("equilibre.json")["creatures"]:
        key, tier, items = npc["id"], npc["identity"]["tier"], npc["capacities"]
        rank, codes = rules["bareme"][str(tier)], [item.get("code") for item in items]
        level = npc["identity"]["niveau"]
        assert rank["niveaux"][0] <= level <= rank["niveaux"][1]
        assert sum(npc["stats"].values()) == 45 + level and all(6 <= v <= 24 for v in npc["stats"].values())
        assert list(npc["resources"].values()) == rank["ressources"]
        assert npc["passives"]["pioche"] == rank["pioche"]
        assert npc["legendaryBreaks"]["nombre"] >= rank["ruptures"]
        assert .75 <= npc["abstract"]["budgetVitalite"] / (rank["pj"] * 200) + .04 and npc["abstract"]["budgetVitalite"] <= rank["pj"] * 250
        for usage in ("Action", "Bonus Action", "Réaction"):
            assert any(item["usage"] == usage and item.get("code") == "AT" for item in items), (key, usage)
        if any((code or "").startswith("R") for code in codes):
            assert "R1" in codes, key
        if tier >= 4:
            assert "R3" in codes, key
        else:
            assert npc["totem"] is None
        assert len({item["id"] for item in items}) == len(items)
        lost = {item["id"] for item in originals[key]["capacities"]} - {item["id"] for item in items}
        assert not lost or tier < 3 and lost <= {"parry", "parade", "block-damage"}
        by_id = {f"{key}/{item['id']}": item for item in items}
        for code, paths in {**rules["controleLourd"], "defense": rules["codes"]["N3"]}.items():
            for path in by_id.keys() & set(paths):
                assert by_id[path]["code"] == ("N3" if code == "defense" else code), path
        for item in items:
            assert item["cost"]["total"] == {"1": 2, "2": 5, "3": 9}.get((item.get("code") or "")[-1:], 0)
            assert not re.search(r"\{(\dx)?(DB|VB|SOIN|PV)", item["description"])
            for number in re.findall(r"^Parade (\d+)", item["description"]):
                assert tier >= 3 and 5 <= int(number) <= 10


def test_damage_matches_the_offensive_budget():
    totals = {}
    for npc in read("equilibre.json")["creatures"]:
        for row in npc["abstract"]["ecartsCapacites"]:
            target, real = totals.setdefault(npc["identity"]["tier"], [0, 0])
            totals[npc["identity"]["tier"]] = [target + row["cibleD6"], real + row["reelD6"]]
    # Un Sbire ne peut pas descendre sous 0,5 DB ou 1d6 : son total dépasse forcément un peu.
    assert all(abs(real / target - 1) < (.35 if tier == 1 else .03) for tier, (target, real) in totals.items())


def test_merged_sheets_keep_their_weapons_and_chosen_mechanics(entries):
    originals = {source["id"]: source for source in read("equilibre.json")["variantes"]}
    variants = read("variantes.json")
    seen = set()
    for item in read("catalogue.json")["creatures"]:
        traits = {t["nom"]: t["description"] for t in entries[item["id"]][2]["passives"]["traits"]}
        for merged in item["sourcesFusionnees"]:
            seen.add(merged["id"])
            text = traits[f'Variante — {merged["nomValide"]}']
            source, choice = originals[merged["id"]], variants[merged["id"]]
            assert all(weapon["nom"] in text for weapon in source["weapons"])
            chosen = [c for c in source["capacities"] if c["id"] in choice["capacites"]]
            missing = set(choice["capacites"]) - {c["id"] for c in chosen}
            assert not missing or item["tier"] < 3 and all(re.search("parr|parade|block", key) for key in missing)
            assert all(c["description"] in text for c in chosen)
        for module in item["modulesRencontre"]:
            assert module["nomValide"] in traits["Modules de rencontre"]
    assert seen == variants.keys() and len(seen) == 28


def test_old_addresses_redirect_to_a_published_page(entries):
    rules = dict(line.split()[:2] for line in (WEB / "public/_redirects").read_text("utf8").splitlines() if line)
    published = {native["id"] for _, _, native in entries.values()}
    for item in read("catalogue.json")["sorties"]:
        target = rules.get(f'/bestiaire/{item["id"]}/')
        assert target == rules.get(f'/bestiaire/{item["id"]}')
        if item["traitement"] == "MODULE_RENCONTRE":
            assert target is None
        elif item["traitement"] == "ARCHIVE_EDITORIALE":
            assert target == "/bestiaire/"
        else:
            assert target.split("/")[2] in published
