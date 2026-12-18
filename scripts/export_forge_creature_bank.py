# ruff: noqa: E501
"""Analyse the published bestiary for the Forge's creature editor and templates.

Reads every native ``cardenveil-npc`` JSON in ``web/public/data/bestiaire`` (the 347 published
creatures: SRD conversions and the NG collection). Produces, per tier, the medians the editor
suggests (PV, armour, movement, thresholds, draw, breaks, resources, number of capacities, save DC),
the distribution of capacity codes, the median damage per code × mode, the vocabularies actually used
(damage types, resistances, sizes, creature types, movement modes, senses, weapon properties, save
skills) and real examples per code × usage.

    py -3.11 scripts/export_forge_creature_bank.py
"""

from __future__ import annotations

import json
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "web" / "public" / "data" / "bestiaire"
OUTPUT = ROOT / "web" / "atelier-app" / "src" / "forge" / "reference" / "creature-bank.generated.json"
STATS = ("force", "agilite", "esprit", "social")
DERIVED = ("pvMax", "mouvement", "initiative", "zoneControle", "seuilMiss", "seuilCritique", "seuilPerception")


def plain(text: object) -> str:
    text = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text.lower()).strip()


def median(values: list[float]) -> float | None:
    clean = [value for value in values if isinstance(value, (int, float))]
    if not clean:
        return None
    result = statistics.median(clean)
    return int(result) if float(result).is_integer() else round(result, 2)


def dominant(stats: dict[str, int]) -> str | None:
    """Dominant characteristic (highest score, first in canonical order on ties); None when flat."""
    ordered = sorted(((stats.get(key) or 0, -index, key) for index, key in enumerate(STATS)), reverse=True)
    if ordered[0][0] - ordered[1][0] < 2:
        return None
    return ordered[0][2]


def main() -> None:
    creatures = []
    for path in sorted(SOURCE.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and data.get("templateId") == "cardenveil-npc" and isinstance(data.get("capacities"), list):
            creatures.append(data)

    by_tier: dict[int, dict[str, list]] = defaultdict(lambda: defaultdict(list))
    codes_by_tier: dict[int, Counter] = defaultdict(Counter)
    damage: dict[str, list[float]] = defaultdict(list)
    dc_by_tier: dict[int, list[int]] = defaultdict(list)
    usage_by_code: dict[str, Counter] = defaultdict(Counter)
    vocab = {key: Counter() for key in ("damageTypes", "resistances", "immunities", "vulnerabilities", "sizes", "types", "movement", "senses", "weaponProperties", "saveSkills", "saveEffects", "triggers", "weaponDice")}
    examples: dict[str, list[dict]] = defaultdict(list)
    profiles: Counter = Counter()

    for npc in creatures:
        tier = npc.get("identity", {}).get("tier") or 0
        stats = npc.get("stats") or {}
        profile = dominant(stats)
        profiles[f"{tier}/{profile or 'flat'}"] += 1
        derived = npc.get("derived") or {}
        for key in DERIVED:
            by_tier[tier][key].append(derived.get(key))
        by_tier[tier]["armure"].append((npc.get("defense") or {}).get("armure"))
        by_tier[tier]["pioche"].append((npc.get("passives") or {}).get("pioche"))
        by_tier[tier]["ruptures"].append((npc.get("legendaryBreaks") or {}).get("nombre"))
        resources = npc.get("resources") or {}
        for key in ("actions", "bonusActions", "reactions", "legendaryActions", "legendaryReactions"):
            by_tier[tier][key].append(resources.get(key))
        by_tier[tier]["capacites"].append(len(npc["capacities"]))
        by_tier[tier]["traits"].append(len((npc.get("passives") or {}).get("traits") or []))
        by_tier[tier]["armes"].append(len(npc.get("weapons") or []))
        by_tier[tier]["niveau"].append(npc.get("identity", {}).get("niveau"))
        by_tier[tier]["budgetCaracteristiques"].append(sum(stats.get(key) or 0 for key in STATS))
        for key in STATS:
            by_tier[tier][key].append(stats.get(key))

        identity = npc.get("identity") or {}
        vocab["sizes"][identity.get("taille") or ""] += 1
        vocab["types"][str(identity.get("typeCreature") or "").split(",")[0].strip()] += 1
        for key, label in (("resistancesMajeures", "resistances"), ("resistancesMineures", "resistances"), ("immunites", "immunities"), ("vulnerabilitesMajeures", "vulnerabilities"), ("vulnerabilitesMineures", "vulnerabilities")):
            for item in (npc.get("defense") or {}).get(key) or []:
                vocab[label][plain(item)] += 1
        passives = npc.get("passives") or {}
        for item in passives.get("modesDeplacement") or []:
            vocab["movement"][str(item).split(":")[0].split(" ")[0].strip().capitalize()] += 1
        for item in passives.get("sens") or []:
            vocab["senses"][re.sub(r"\s*\d+\s*m.*$", "", str(item)).strip().capitalize()] += 1
        for weapon in npc.get("weapons") or []:
            for item in weapon.get("typeDegats") or []:
                vocab["damageTypes"][plain(item)] += 1
            for item in weapon.get("proprietes") or []:
                vocab["weaponProperties"][str(item).strip()] += 1
            die = weapon.get("de")
            vocab["weaponDice"][str(die).lstrip("d")] += 1

        for capacity in npc["capacities"]:
            code = capacity.get("code") or "—"
            codes_by_tier[tier][code] += 1
            usage = capacity.get("usage") or ""
            usage_by_code[code][usage] += 1
            for component in capacity.get("damage") or []:
                if isinstance(component, dict) and isinstance(component.get("value"), (int, float)):
                    damage[f"{code}/{component.get('mode')}"].append(component["value"])
            save = capacity.get("save")
            if isinstance(save, dict):
                if isinstance(save.get("dc"), (int, float)):
                    dc_by_tier[tier].append(save["dc"])
                vocab["saveSkills"][plain(save.get("skill"))] += 1
                vocab["saveEffects"][str(save.get("effectOnSuccess") or save.get("effectOnFailure") or "").strip()] += 1
            if capacity.get("trigger"):
                vocab["triggers"][str(capacity["trigger"]).strip()] += 1
            key = f"{code}/{usage}"
            if len(examples[key]) < 5 and capacity.get("name"):
                examples[key].append({
                    "name": re.sub(r"\s*\(\)\s*$", "", str(capacity["name"])),
                    "creature": npc.get("identity", {}).get("nom"),
                    "tier": tier,
                    "profile": profile,
                    "damage": [f"{c.get('value')} {c.get('mode')}" for c in capacity.get("damage") or [] if isinstance(c, dict)],
                    "description": re.sub(r"\s+", " ", str(capacity.get("description") or ""))[:180],
                })

    tiers = {}
    for tier, values in sorted(by_tier.items()):
        tiers[str(tier)] = {"n": len(values["capacites"]), **{key: median(items) for key, items in values.items()}}
    output = {
        "source": "web/public/data/bestiaire/*.json (scripts/export_forge_creature_bank.py)",
        "creatures": len(creatures),
        "tiers": tiers,
        "codesByTier": {str(tier): dict(counter.most_common()) for tier, counter in sorted(codes_by_tier.items())},
        "damage": {key: {"n": len(values), "median": median(values)} for key, values in sorted(damage.items())},
        "dcByTier": {str(tier): median(values) for tier, values in sorted(dc_by_tier.items())},
        "usageByCode": {code: dict(counter.most_common()) for code, counter in sorted(usage_by_code.items())},
        "profiles": dict(profiles.most_common()),
        "vocabulary": {key: [item for item, count in counter.most_common(40) if item] for key, counter in vocab.items()},
        "examples": dict(sorted(examples.items())),
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} — {len(creatures)} créatures, tiers {list(tiers)}")


if __name__ == "__main__":
    main()
