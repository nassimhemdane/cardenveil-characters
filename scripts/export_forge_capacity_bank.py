# ruff: noqa: E501
"""Analyse the published capacity bank for the Forge's capacity templates.

Reads ``web/public/data/characters.json`` (every published character, 560+ capacities) and
``web/public/pictos/mapping.json`` (the pictogram chosen for each capacity on the site). Produces:

- the stat profile of each character (one, two or three dominant characteristics);
- a classification of each capacity by colour, action type, concentration and role tags
  (damage, zone, hard control, protection, mobility, buff, heal, summon), found by keywords;
- average base costs per colour × action type, and per colour × role, used as default costs;
- the pictograms most often used for each role, used as default illustrations;
- a few real capacities per role as examples.

    py -3.11 scripts/export_forge_capacity_bank.py
"""

from __future__ import annotations

import json
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHARACTERS = ROOT / "web" / "public" / "data" / "characters.json"
MAPPING = ROOT / "web" / "public" / "pictos" / "mapping.json"
OUTPUT = ROOT / "web" / "atelier-app" / "src" / "forge" / "reference" / "capacity-bank.generated.json"

STATS = ("force", "agilite", "esprit", "social")
STAT_WORDS = {"force": "force", "agilite": "agilit", "esprit": "esprit", "social": "social"}
GAP = 4  # a stat is "dominant" when it leads the next one by at least this much

# Role tags, by keyword on the normalised (lower-case, accent-free) text of the capacity.
ROLES = {
    "damage": r"\bdegats?\b|\bd\d+\b|\bdommages?\b",
    "zone": r"\bzone\b|\bcone\b|\brayon\b|\bligne\b|\bautour\b|toutes les creatures|chaque creature|\bexplos",
    "hard-control": r"immobilis|etourdi|paralys|entrav|enracin|\bgel(e|ee|ees|es)?\b|petrif|incapacit|\bprone\b|renvers|au sol|sommeil|endormi|stun|fige|\bgele\b",
    "soft-control": r"repouss|attir|ralenti|desavantage|aveugl|silence|peur|effray|terrif|provoqu|confus",
    "protection": r"\bpar(e|ez|ade|er)\b|bouclier|reduis(ez)? les degats|annul|absorb|intercept|proteg|esquiv|devi|bloqu|resist",
    "mobility": r"teleport|bondis|deplac|\bdash\b|\bsaut|\bvol(ez|er|e)\b|gliss|\bmetres? (en|vers|dans)|travers|\bruee|charge",
    "buff": r"avantage|\bbonus\b|augment|renforc|gagn|inspir|\+\s?\d|double|amplifi|benefici",
    "heal": r"\bsoin|soign|recuper|regagn|\bpv\b.*(rend|regagn)|guer",
    "summon": r"invoqu|compagnon|familier|creature alliee|\bpet\b|totem",
    "special": r"\bmeta\b|cartes?\b|pioch|defauss|\bmain\b|cristallis|echang|\btoken|jeton",
}
EXCLUDED = {"goldomus"}


def normalise(text: str) -> str:
    text = re.sub(r"<[^>]*>", " ", str(text or ""))
    text = text.replace("’", "'")
    text = (text.encode("ascii", "ignore").decode() if text.isascii() else
            "".join(ch for ch in __import__("unicodedata").normalize("NFKD", text) if not __import__("unicodedata").combining(ch)))
    return re.sub(r"\s+", " ", text.lower()).strip()


def profile(stats: dict[str, int]) -> dict[str, object]:
    """Dominant stats: 1, 2 or 3 of them, else 'flat'."""
    ordered = sorted(((stats.get(key, 0) or 0, key) for key in STATS), reverse=True)
    values = [value for value, _ in ordered]
    keys = [key for _, key in ordered]
    if values[0] - values[1] >= GAP:
        return {"kind": 1, "stats": keys[:1], "id": keys[0]}
    if values[1] - values[2] >= GAP:
        pair = keys[:2] if values[0] > values[1] else sorted(keys[:2], key=STATS.index)
        return {"kind": 2, "stats": pair, "id": "-".join(pair), "tie": values[0] == values[1]}
    if values[2] - values[3] >= GAP:
        trio = sorted(keys[:3], key=STATS.index)
        return {"kind": 3, "stats": trio, "id": "-".join(trio)}
    return {"kind": 0, "stats": [], "id": "flat"}


def usage_kind(usage: str) -> str:
    text = normalise(usage)
    if "reaction" in text:
        return "reaction"
    if "bonus" in text:
        return "bonus"
    if "action" in text:
        return "action"
    return "other"


def classify(capacity: dict[str, object]) -> dict[str, object]:
    text = normalise(" ".join(str(capacity.get(key, "")) for key in ("name", "description", "usage", "save")))
    text += " " + normalise(str((capacity.get("value") or {}).get("main", "")))
    tags = [role for role, pattern in ROLES.items() if re.search(pattern, text)]
    incantation = next((key for key, word in STAT_WORDS.items() if word in normalise(capacity.get("incantation", ""))), None)
    cost = capacity.get("cost") or {}
    return {
        "color": cost.get("color") or None,
        "usage": usage_kind(str(capacity.get("usage", ""))),
        "concentration": "concentration" in text,
        "tags": tags,
        "incantation": incantation,
        "base": cost.get("base") if isinstance(cost.get("base"), int) and cost.get("base", 0) > 0 else None,
    }


def rounded_mean(values: list[int]) -> dict[str, object] | None:
    if not values:
        return None
    return {"n": len(values), "mean": round(statistics.mean(values), 1), "median": statistics.median(values)}


def main() -> None:
    characters = json.loads(CHARACTERS.read_text(encoding="utf-8"))
    mapping = json.loads(MAPPING.read_text(encoding="utf-8")).get("characters", {})

    profiles: Counter[str] = Counter()
    capacities = []
    for character in characters:
        if character.get("id") in EXCLUDED:
            continue
        prof = profile(character.get("stats") or {})
        profiles[prof["id"]] += 1
        icons = mapping.get(character.get("id"), {})
        for index, capacity in enumerate(character.get("capacities") or [], start=1):
            info = classify(capacity)
            icon = icons.get(str(index), {}) if isinstance(icons, dict) else {}
            capacities.append({
                "character": character.get("id"), "profile": prof["id"], "name": capacity.get("name", ""),
                "description": re.sub(r"<[^>]*>", "", str(capacity.get("description", "")))[:200],
                "icon": icon.get("icon") if isinstance(icon, dict) else None,
                **info,
            })

    by_usage: dict[str, list[int]] = defaultdict(list)
    by_role: dict[str, list[int]] = defaultdict(list)
    by_color: dict[str, list[int]] = defaultdict(list)
    icons_by_role: dict[str, Counter[str]] = defaultdict(Counter)
    examples: dict[str, list[dict[str, str]]] = defaultdict(list)
    for item in capacities:
        if item["base"] is not None and item["color"]:
            by_color[item["color"]].append(item["base"])
            by_usage[f"{item['color']}/{item['usage']}"].append(item["base"])
            for tag in item["tags"]:
                by_role[f"{item['color']}/{tag}"].append(item["base"])
                by_role[tag].append(item["base"])
        for tag in item["tags"] + (["concentration"] if item["concentration"] else []):
            if item["icon"]:
                icons_by_role[tag][item["icon"]] += 1
            key = f"{tag}/{item['usage']}"
            if len(examples[key]) < 4 and item["name"]:
                examples[key].append({"name": item["name"], "character": item["character"], "color": item["color"] or "",
                                      "incantation": item["incantation"] or "", "description": item["description"]})

    output = {
        "source": "web/public/data/characters.json + web/public/pictos/mapping.json (scripts/export_forge_capacity_bank.py)",
        "characters": sum(profiles.values()),
        "capacities": len(capacities),
        "profiles": dict(profiles.most_common()),
        "costs": {
            "byColor": {key: rounded_mean(values) for key, values in sorted(by_color.items())},
            "byColorUsage": {key: rounded_mean(values) for key, values in sorted(by_usage.items())},
            "byRole": {key: rounded_mean(values) for key, values in sorted(by_role.items())},
        },
        "usages": dict(Counter(f"{item['color']}/{item['usage']}" for item in capacities if item["color"]).most_common()),
        "roles": dict(Counter(tag for item in capacities for tag in item["tags"]).most_common()),
        "concentration": sum(1 for item in capacities if item["concentration"]),
        "iconsByRole": {role: [icon for icon, _ in counter.most_common(5)] for role, counter in sorted(icons_by_role.items())},
        "examples": dict(sorted(examples.items())),
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} — {len(capacities)} capacités, profils : {dict(profiles.most_common(6))}")


if __name__ == "__main__":
    main()
