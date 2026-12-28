"""Publish the 48 editorial NPC statblocks as native `cardenveil-npc` JSON and bestiary pages.

The passation archive stores the creatures in the Improved Initiative 3.16.2 export format.
This module converts them, without touching the originals, to the native NPC contract already
consumed by the Initiative tracker (`web/initiative-app/common/CardenveilNpc.ts`) and renders a
catalogue and one detail page per creature with the visual language of the character sheets.
"""

from __future__ import annotations

import copy
import json
import math
import re
import shutil
import tempfile
import unicodedata
from html import escape
from pathlib import Path

from bestiary_icons import match_icon

RANKS = {
    "Minion": (1, "Sbire"),
    "Minor": (2, "Mineur"),
    "Common": (3, "Commun"),
    "Major": (4, "Majeur"),
    "Boss": (5, "Boss"),
    "Calamity": (6, "Calamité"),
}
SIZES = {"TP": "Très petite", "P": "Petite", "M": "Moyenne", "G": "Grande", "TG": "Très grande", "Gig": "Gigantesque"}
STAT_LETTERS = {"F": "force", "A": "agilite", "E": "esprit", "S": "social"}
STAT_LABELS = {"force": "Force", "agilite": "Agilité", "esprit": "Esprit", "social": "Social"}
# Costs follow the conversion guide §6.2 (2 / 5 / 9); the colour is the card suit family.
CODES = {
    "AT": (0, None, "Attaque gratuite"),
    "R1": (2, "red", "Assaut"),
    "R2": (5, "red", "Assaut"),
    "R3": (9, "red", "Assaut"),
    "N1": (2, "black", "Manœuvre"),
    "N2": (5, "black", "Manœuvre"),
    "N3": (9, "black", "Manœuvre"),
}
USAGES = {
    "Actions": "Action",
    "BonusActions": "Bonus Action",
    "Reactions": "Réaction",
    "LegendaryActions": "Action légendaire",
    "MythicActions": "Action mythique",
}
MOVEMENT = {"walk": "marche", "fly": "Vol", "climb": "Escalade", "burrow": "Fouissement", "swim": "Nage"}
# Traits that only restate structured data; everything else becomes a passive trait.
STRUCTURAL_TRAITS = {
    "Seuil de Miss", "Seuil de Critique", "Profil", "Ressources", "Budget (notes MJ)",
    "Perception et zone de contrôle", "Sens particuliers", "Déplacements spéciaux", "Équipement source",
    "Résistances majeures", "Vulnérabilités majeures",
}
SKILL_WORDS = (
    "Athlétisme|Résilience|Acrobaties|Discrétion|Escamotage|Arcanes|Investigation|Perception|Culture|Survie|"
    "Persuasion|Tromperie|Intimidation|Représentation|Perspicacité|Dressage"
)
WEAPON_PREFIX = "Arme / attaque naturelle — "
ATTRIBUTION = (
    "This work includes material from the System Reference Document 5.1 (\"SRD 5.1\") by Wizards of the "
    "Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is "
    "licensed under the Creative Commons Attribution 4.0 International License, available at "
    "https://creativecommons.org/licenses/by/4.0/legalcode."
)


def slugify(value: str) -> str:
    """Build a stable ASCII identifier from a French label."""
    text = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode()
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", text.lower())).strip("-")


def modifier(score: int) -> int:
    """Return the Cardenveil characteristic modifier."""
    return math.floor((score - 10) / 2)


def number(text: str) -> float | int:
    """Parse French or English decimal notation, keeping integers integral."""
    value = float(str(text).replace(",", "."))
    return int(value) if value.is_integer() else value


def signed(value: int) -> str:
    """Format a modifier with its sign."""
    return f"+{value}" if value >= 0 else str(value)


def parse_type(value: str) -> tuple[str | None, str]:
    """Split the size prefix from the creature type (\"TG Dragon\")."""
    match = re.match(r"^(TP|P|M|G|TG|Gig)\s+(.+)$", value.strip())
    return (match.group(1), match.group(2)) if match else (None, value.strip())


def parse_weapon(name: str, content: str, stats: dict[str, int], npc_id: str, used: set[str]) -> dict:
    """Convert \"d6+5 Tranchant; A (16); Finesse; Fluide\" into a native weapon.

    The statblock bonus is the total modifier (Mod + X, guide §7.4). The tracker adds the stat
    modifier itself, so only X is stored in `bonusDegats`.
    """
    match = re.match(r"^d(\d+)\s*([+-]\s*\d+)?\s+([^;]+);\s*([FAES])\s*\((\d+)\);?(.*)$", content.strip())
    if not match:
        raise ValueError(f"Arme non reconnue pour {npc_id}: {content!r}")
    sides, bonus, damage_type, letter, score, properties = match.groups()
    stat = STAT_LETTERS[letter]
    total = int(bonus.replace(" ", "")) if bonus else 0
    if int(score) != stats[stat]:
        raise ValueError(f"Score d'arme incohérent pour {npc_id}: {content!r}")
    base = slugify(name) or "arme"
    identifier = base
    counter = 2
    while identifier in used:
        identifier = f"{base}-{counter}"
        counter += 1
    used.add(identifier)
    return {
        "id": identifier,
        "nom": name.strip(),
        "de": f"d{sides}",
        "caracteristique": stat,
        "bonusDegats": total - modifier(stats[stat]),
        "bonusTotal": total,
        "critique": int(sides),
        "typeDegats": [damage_type.strip()],
        "proprietes": [item.strip().rstrip(".") for item in properties.split(";") if item.strip().rstrip(".")],
    }


def capacity_weapon(base_name: str, die: str, total: int, damage_type: str, weapons: list[dict]) -> dict | None:
    """Find the weapon used by a DB component, preferring a name match over a profile match."""
    candidates = [
        weapon for weapon in weapons
        if weapon["de"] == die and weapon["bonusTotal"] == total and weapon["typeDegats"] == [damage_type]
    ]
    if not candidates:
        return None
    target = slugify(re.split(r"\s+—\s+", base_name)[0])
    for weapon in candidates:
        if target in {slugify(part) for part in weapon["nom"].split(" / ")}:
            return weapon
    return candidates[0]


def parse_capacity(section: str, entry: dict, weapons: list[dict], npc_id: str, index: int) -> dict:
    """Keep the raw description and extract the structured parts the tracker can roll."""
    name_match = re.match(r"^(AT|R[123]|N[123])\s*\((\d+)\)\s*—\s*(.+)$", entry["Name"].strip())
    if not name_match:
        raise ValueError(f"Capacité sans catégorie pour {npc_id}: {entry['Name']!r}")
    code, declared_cost, base_name = name_match.groups()
    cost, color, family = CODES[code]
    if int(declared_cost) != cost:
        raise ValueError(f"Coût {declared_cost} inattendu pour {code} ({npc_id})")
    content = entry["Content"].strip()
    damage: list[dict] = []
    for match in re.finditer(r"(\d+(?:[.,]\d+)?)\s*DB\s+(\S+)\s*\(d(\d+)\s*([+-]\s*\d+)?;\s*critique\s*(\d+)(?:;\s*([^)]*))?\)", content):
        value, damage_type, sides, bonus, critical, properties = match.groups()
        total = int(bonus.replace(" ", "")) if bonus else 0
        weapon = capacity_weapon(base_name, f"d{sides}", total, damage_type, weapons)
        component = {"mode": "DB", "value": number(value), "damageType": damage_type, "critique": int(critical)}
        if weapon:
            component["weaponId"] = weapon["id"]
        else:
            component["arme"] = f"d{sides}{signed(total)}" + (f"; {properties}" if properties else "")
        damage.append(component)
    for match in re.finditer(r"(\d+)\s*d6\s*VB\s+(\S+?)(?=[.,;)]|\s|$)", content):
        damage.append({"mode": "VB", "value": int(match.group(1)), "damageType": match.group(2)})
    capacity: dict = {
        "id": f"{npc_id}-{slugify(base_name) or 'capacite'}-{index}",
        "name": base_name.strip(),
        "usage": USAGES[section],
        "code": code,
        "categorie": family,
        "cost": {"total": cost, "color": color},
        "description": content,
    }
    if damage:
        capacity["damage"] = damage
    reach = re.search(r"Portée\s*(\d+(?:[.,]\d+)?)\s*m", content)
    if reach:
        capacity["portee"] = f"{reach.group(1)} m"
    zone = re.search(r"Zone\s*:\s*([^.]+)", content)
    if zone:
        capacity["zone"] = zone.group(1).strip()
    save = re.search(rf"({SKILL_WORDS})\s+DC\s*(\d+)\s*(:|ou)\s*([^.;]+)", content)
    if save:
        skill, dc, separator, effect = save.groups()
        capacity["save"] = {"skill": skill, "dc": int(dc)}
        capacity["save"]["effectOnSuccess" if separator == ":" else "effectOnFailure"] = effect.strip()
    if section == "Reactions":
        trigger = re.search(r"((?:Quand|Lorsqu|Si)\b[^.]*\.)", content)
        if trigger:
            capacity["trigger"] = trigger.group(1).strip()
    return capacity


def parse_traits(traits: list[dict]) -> dict:
    """Read the structural traits emitted by the converter into typed values."""
    found: dict = {"passifs": [], "equipement": None}
    for trait in traits:
        name, content = trait["Name"].strip(), trait["Content"].strip()
        if name == "Seuil de Miss":
            found["seuilMiss"] = int(content)
        elif name.startswith("Ruptures legendaires"):
            found["ruptures"] = int(re.search(r"\((\d+)/", name).group(1))
        elif name == "Ressources":
            match = re.match(r"(\d+) Actions?, (\d+) Bonus Actions?, (\d+) Reactions?", content)
            found["ressources"] = tuple(int(value) for value in match.groups())
        elif name == "Profil":
            match = re.match(r"Niveau (\d+); rang (\w+); équivalent ([\d.,]+) PJ; Pioche \((\d+)\)", content)
            found["niveau"], found["rang"] = int(match.group(1)), match.group(2)
            found["equivalentPj"], found["pioche"] = number(match.group(3)), int(match.group(4))
        elif name == "Perception et zone de contrôle":
            match = re.match(r"Seuil de perception (\d+); zone de contrôle ([\d.,]+) m", content)
            found["seuilPerception"], found["zoneControle"] = int(match.group(1)), number(match.group(2))
        elif name == "Budget (notes MJ)":
            match = re.match(
                r"Vitalité (\d+) → (\d+) PV; offensif ([\d.,]+)d6; unités A ([\d.,]+)d6 / BA ([\d.,]+)d6 / R ([\d.,]+)d6",
                content,
            )
            found["budget"] = {
                "vitaliteInitiale": int(match.group(1)), "pvFinaux": int(match.group(2)),
                "offensif": number(match.group(3)), "action": number(match.group(4)),
                "bonusAction": number(match.group(5)), "reaction": number(match.group(6)),
            }
        elif name == "Équipement source":
            match = re.match(r"^(.*?)\. Armure passive (\d+); Déflexion (\d+)\.", content)
            found["equipement"] = {
                "nom": ", ".join(part.strip() for part in match.group(1).split(";") if part.strip()),
                "valeur": int(match.group(2)), "deflexion": int(match.group(3)),
                "note": content[match.end():].strip(),
            }
        elif name.startswith(WEAPON_PREFIX):
            found.setdefault("armes", []).append((name[len(WEAPON_PREFIX):], content))
        elif name not in STRUCTURAL_TRAITS:
            found["passifs"].append({"nom": name, "description": content})
    return found


def to_native_npc(statblock: dict, npc_id: str, index_entry: dict, image: dict | None, notes: dict | None) -> dict:
    """Map one Improved Initiative export to the native NPC schema without inventing values."""
    stats = {
        "force": statblock["Abilities"]["Str"], "agilite": statblock["Abilities"]["Dex"],
        "esprit": statblock["Abilities"]["Int"], "social": statblock["Abilities"]["Cha"],
    }
    traits = parse_traits(statblock["Traits"])
    size, creature_type = parse_type(statblock["Type"])
    tier, rank_label = RANKS[traits["rang"]]
    if traits["rang"] != index_entry["rank"] or traits["niveau"] != index_entry["level"]:
        raise ValueError(f"Index et fiche divergent pour {npc_id}")
    used_ids: set[str] = set()
    weapons = [parse_weapon(name, content, stats, npc_id, used_ids) for name, content in traits.get("armes", [])]
    capacities = [
        parse_capacity(section, entry, weapons, npc_id, position)
        for section in ("Actions", "BonusActions", "Reactions", "LegendaryActions", "MythicActions")
        for position, entry in enumerate(statblock.get(section) or [], start=1)
    ]
    movement = None
    modes = ["marche"]
    for speed in statblock["Speed"]:
        match = re.match(r"^(\w+)\s+(\d+(?:[.,]\d+)?)\s*m$", speed.strip())
        if match and match.group(1) == "walk":
            movement = number(match.group(2))
        elif match:
            modes.append(f"{MOVEMENT.get(match.group(1), match.group(1))} {match.group(2)} m")
    actions, bonus_actions, reactions = traits["ressources"]
    budget = traits["budget"]
    equipment = traits["equipement"]
    source_name = index_entry["source_name"]
    npc = {
        "templateId": "cardenveil-npc",
        "schemaVersion": 1,
        "id": npc_id,
        "portrait": image["image_url"] if image else None,
        "identity": {
            "nom": index_entry["name"],
            "niveau": traits["niveau"],
            "tier": tier,
            "rang": traits["rang"],
            "rangLabel": rank_label,
            "taille": size,
            "tailleLabel": SIZES.get(size, size),
            "typeCreature": creature_type,
            "nomSource": source_name,
        },
        "stats": stats,
        "derived": {
            "pvMax": statblock["HP"]["Value"],
            "mouvement": movement,
            "initiative": statblock["InitiativeModifier"],
            "zoneControle": traits["zoneControle"],
            "seuilMiss": traits["seuilMiss"],
            # Guide §4.6: the critical threshold is the maximum of each DB die, never a fixed number.
            "seuilCritique": "max. du dé",
            "seuilPerception": traits["seuilPerception"],
        },
        "skills": {"maitrisees": [skill["Name"] for skill in statblock["Skills"]]},
        "defense": {
            "armure": statblock["AC"]["Value"],
            "resistancesMineures": [],
            "resistancesMajeures": list(statblock["DamageResistances"]),
            "immunites": list(statblock["DamageImmunities"]),
            "immunitesConditions": list(statblock["ConditionImmunities"]),
            "vulnerabilitesMineures": [],
            "vulnerabilitesMajeures": list(statblock["DamageVulnerabilities"]),
        },
        "legendaryBreaks": {"nombre": traits["ruptures"]},
        "resources": {"actions": actions, "bonusActions": bonus_actions, "reactions": reactions},
        "weapons": weapons,
        "equipment": {
            "armure": {
                "nom": equipment["nom"] if equipment else "",
                "valeur": statblock["AC"]["Value"],
                "deflexion": equipment["deflexion"] if equipment else 1,
            },
            "autres": [],
        },
        "passives": {
            "pioche": traits["pioche"],
            "modesDeplacement": modes,
            "sens": list(statblock["Senses"]),
            "langues": list(statblock["Languages"]),
            "traits": traits["passifs"],
        },
        "capacities": capacities,
        "phases": [],
        "abstract": {
            "equivalentPj": traits["equivalentPj"],
            "budgetVitalite": budget["vitaliteInitiale"],
            "pvFinaux": budget["pvFinaux"],
            "budgetOffensif": {
                "global": budget["offensif"], "action": budget["action"],
                "bonusAction": budget["bonusAction"], "reaction": budget["reaction"],
            },
            "corrections": (notes or {}).get("corrections"),
            "ecartsCapacites": [
                {"name": audit["name"], "section": audit["section"], "tier": audit["tier"],
                 "cibleD6": audit["target_d6"], "reelD6": audit["actual_direct_d6"], "ecartD6": audit["deviation_d6"]}
                for audit in (notes or {}).get("action_audit", [])
            ],
            "pointsDeRevue": (notes or {}).get("review_flags", []),
        },
        "source": {
            "statut": index_entry["status"],
            "nom": source_name,
            "cr": index_entry["source_cr"],
            "corpus": index_entry.get("corpus", "SRD 5.1 (2014) via 5e-bits"),
            "licence": ("Open Game License 1.0a — The Secrets of Skyhorn Lighthouse © 2017 The Arcane Library, LLC"
                        if "OGL" in index_entry.get("corpus", "") else "CC BY 4.0 — " + ATTRIBUTION),
            "aventure": index_entry.get("adventure"),
            "fichier": index_entry["file"],
            "versionExport": statblock.get("Version"),
            "noteEquipement": equipment["note"] if equipment else None,
        },
        "image": {
            "url": image["image_url"] if image else None,
            "licence": image["licence"] if image else None,
            "verification": image["verification"] if image else None,
        } if image else None,
        "notes": statblock.get("Description", ""),
    }
    return npc


def load_bestiary(source: Path, images: Path, notes_path: Path | None = None) -> list[tuple[dict, dict, dict]]:
    """Read index, statblocks, image mapping and notes; return (npc, catalogue entry, original)."""
    index = json.loads((source / "index.json").read_text(encoding="utf-8"))
    image_map = {item["id"]: item for item in json.loads(images.read_text(encoding="utf-8"))} if images.is_file() else {}
    notes_file = notes_path or source / "notes_conversion.json"
    notes_map = {item["file"]: item for item in json.loads(notes_file.read_text(encoding="utf-8"))} if notes_file.is_file() else {}
    result = []
    for entry in index:
        path = source / entry["file"]
        npc_id = path.stem
        original = json.loads(path.read_text(encoding="utf-8"))
        npc = to_native_npc(original, npc_id, entry, image_map.get(npc_id), notes_map.get(entry["file"]))
        result.append((npc, catalogue_entry(npc), original))
    result.sort(key=lambda item: (item[0]["identity"]["tier"], item[0]["identity"]["niveau"], item[0]["identity"]["nom"]))
    return result


TIER_RANKS = {tier: (rank, label) for rank, (tier, label) in RANKS.items()}
PREPARATION_FILE = Path(__file__).resolve().parent / "bestiaire" / "preparation.json"
CUSTOM_DIR = Path(__file__).resolve().parent / "bestiaire" / "custom"
VERIFIED_FILE = Path(__file__).resolve().parent / "bestiaire" / "verified.json"


def verified_ids() -> set[str]:
    """Creatures explicitly validated by the GM; everything else starts unverified."""
    return set(json.loads(VERIFIED_FILE.read_text(encoding="utf-8"))) if VERIFIED_FILE.is_file() else set()


def complete_custom(source: dict) -> dict:
    """Fill the presentation fields of a hand-written native NPC without changing its values."""
    npc = json.loads(json.dumps(source))
    identity = npc.setdefault("identity", {})
    rank, label = TIER_RANKS.get(identity.get("tier"), ("Custom", "Personnalisé"))
    identity.setdefault("rang", rank)
    identity.setdefault("rangLabel", label)
    identity.setdefault("tailleLabel", SIZES.get(identity.get("taille"), identity.get("taille")))
    identity.setdefault("nomSource", "Création MJ")
    identity.setdefault("typeCreature", "PNJ")
    npc.setdefault("derived", {}).setdefault("seuilPerception", None)
    npc.setdefault("defense", {}).setdefault("immunitesConditions", [])
    passives = npc.setdefault("passives", {})
    for key in ("sens", "langues", "traits", "modesDeplacement"):
        passives.setdefault(key, [])
    passives.setdefault("pioche", 0)
    npc.setdefault("skills", {}).setdefault("maitrisees", [])
    npc["abstract"] = {"equivalentPj": None, **(npc.get("abstract") or {})}
    npc["equipment"] = {"armure": {"nom": "", "valeur": npc["defense"].get("armure"), "deflexion": 1}}
    npc["source"] = {"statut": "Création MJ", "nom": "Création MJ", "cr": None, "corpus": "Cardenveil",
                     "noteEquipement": npc.get("notes") or None}
    for weapon in npc.get("weapons", []):
        sides = int(str(weapon.get("de", "")).lstrip("dD") or 0)
        weapon["de"] = f"d{sides}"
        weapon.setdefault("critique", sides)
        weapon.setdefault("bonusTotal", modifier(npc["stats"][weapon["caracteristique"]]) + weapon.get("bonusDegats", 0))
        weapon.setdefault("proprietes", [])
        weapon.setdefault("typeDegats", [])
    for capacity in npc.get("capacities", []):
        capacity.setdefault("categorie", CODES.get(capacity.get("code"), (0, None, "Capacité"))[2])
        if not capacity.get("damage"):
            capacity.pop("damage", None)
        if not capacity.get("save"):
            capacity.pop("save", None)
    return npc


def load_custom() -> list[tuple[dict, dict, dict]]:
    """Hand-written native NPCs (web/bestiaire/custom); the original JSON goes to the tracker."""
    items = []
    for path in sorted(CUSTOM_DIR.glob("*.json")) if CUSTOM_DIR.is_dir() else []:
        source = json.loads(path.read_text(encoding="utf-8"))
        npc = complete_custom(source)
        items.append((npc, catalogue_entry(npc), source))
    return items


FORGE_DIR = CUSTOM_DIR.with_name("forge")


def without_none(value):
    """Drop unset fields: the Forge stores them as null, the pages expect them absent."""
    if isinstance(value, dict):
        return {key: without_none(item) for key, item in value.items() if item is not None}
    return [without_none(item) for item in value if item is not None] if isinstance(value, list) else value


def complete_forge(source: dict, replaced: dict | None = None) -> dict:
    """Make a creature published from the Forge displayable, whatever its author left empty."""
    npc = without_none(source)
    for section, defaults in {
        "stats": dict.fromkeys(STAT_LABELS, 10),
        "derived": {"mouvement": None, "initiative": 0, "zoneControle": 1.5, "seuilMiss": 1},
        "defense": {"armure": 0, **{key: [] for key in (
            "resistancesMajeures", "resistancesMineures", "immunites", "vulnerabilitesMajeures", "vulnerabilitesMineures")}},
        "resources": {"actions": 1, "bonusActions": 0, "reactions": 0}, "legendaryBreaks": {"nombre": 0},
    }.items():
        npc[section] = {**defaults, **(npc.get(section) or {})}
    npc["weapons"] = [weapon for weapon in npc.get("weapons", []) if weapon.get("nom") and weapon.get("de")]
    for index, weapon in enumerate(npc["weapons"]):
        weapon.setdefault("id", f"arme-{index + 1}")
        weapon.setdefault("bonusDegats", 0)
        if weapon.get("caracteristique") not in STAT_LABELS:
            weapon["caracteristique"] = "force"
    npc["capacities"] = [capacity for capacity in npc.get("capacities", []) if capacity.get("name")]
    for capacity in npc["capacities"]:
        capacity["cost"] = {"color": None, "total": 0, **capacity.get("cost", {})}
        capacity.setdefault("description", "")
        capacity.setdefault("usage", "Action")
        capacity["damage"] = [item for item in capacity.get("damage", []) if item.get("mode") and "value" in item]
        if not {"skill", "dc"} <= set(capacity.get("save") or {}):
            capacity.pop("save", None)
    passives = npc.setdefault("passives", {})
    passives["traits"] = [{"description": "", **trait} for trait in passives.get("traits", []) if trait.get("nom")]
    totem = npc.get("totem") or {}
    npc["totem"] = {"description": "", **totem} if totem.get("nom") else None
    npc["narrative"] = npc.get("narrative") if isinstance(npc.get("narrative"), dict) else {}
    budget = (npc.get("abstract") or {}).get("budgetOffensif")
    if budget:
        npc["abstract"]["budgetOffensif"] = {"action": 0, "bonusAction": 0, "reaction": 0, **budget}
    if replaced:  # Updated site creature: keep its collection, attribution and illustration.
        npc["identity"]["nomSource"] = replaced["identity"]["nomSource"]
    npc = complete_custom(npc)
    # Private GM notes stay in the native JSON, not on the public page.
    npc["source"]["noteEquipement"] = None
    if replaced:
        npc["source"] = {**replaced["source"], "statut": "Création MJ"}
        if not str(npc.get("portrait") or "").startswith("/bestiaire-assets/forge/"):
            npc["portrait"] = replaced.get("portrait")
            if replaced.get("credit"):
                npc["credit"] = replaced["credit"]
    npc.setdefault("portrait", None)
    return npc


def merge_forge(items: list[tuple[dict, dict, dict]], folder: Path = FORGE_DIR) -> list[tuple[dict, dict, dict]]:
    """Add the creatures published from the Forge; the same identifier replaces the site creature.

    An unusable sheet is skipped with a warning (the previous version stays): one publication must
    never block the whole site.
    """
    from bestiary_pdf import export

    result = {npc["id"]: (npc, entry, original) for npc, entry, original in items}
    for path in sorted(folder.glob("*.json")) if folder.is_dir() else []:
        try:
            source = {**json.loads(path.read_text(encoding="utf-8")), "id": path.stem, "templateId": "cardenveil-npc"}
            npc = complete_forge(source, result[path.stem][0] if path.stem in result else None)
            entry = catalogue_entry(npc)
            detail_body(npc, entry)
        except Exception as error:  # noqa: BLE001 - any malformed sheet, whatever the cause
            print(f"WARNING bestiaire: {path.name} ignorée ({type(error).__name__}: {error})")
            continue
        try:
            with tempfile.TemporaryDirectory() as temporary:
                export(npc, Path(temporary) / "essai.pdf")
        except Exception as error:  # noqa: BLE001
            print(f"WARNING bestiaire: {path.name} publiée sans PDF ({error})")
            npc["sansPdf"] = True
        result[path.stem] = (npc, entry, source)
    return list(result.values())


def icon_credit(icon: str) -> dict:
    author, symbol = icon.split("--", 1)
    return {"titre": symbol, "auteur": author,
            "source": f"https://game-icons.net/1x1/{author}/{symbol}.html",
            "licence": "Game-icons.net · CC BY 3.0"}


def variant_trait(source: dict, choice: dict) -> dict:
    """Describe a merged sheet as one optional trait, quoting its own mechanics word for word."""
    lines = ["Option : remplace des capacités équivalentes, ne s'y ajoute pas."]
    if choice.get("note"):
        lines.append(choice["note"])
    for weapon in source["weapons"]:
        bonus = modifier(source["stats"][weapon["caracteristique"]]) + weapon["bonusDegats"]
        details = ", ".join(weapon["typeDegats"] + weapon["proprietes"])
        lines.append(f'Arme — {weapon["nom"]} : d{weapon["de"]}{signed(bonus)} ({details}).')
    traits = {trait["nom"]: trait["description"] for trait in source["passives"]["traits"]}
    lines += [f"{name} : {traits[name]}" for name in choice["traits"]]
    capacities = {item["id"]: item for item in source["capacities"]}
    for key in filter(capacities.get, choice["capacites"]):  # Pas de parade sous le rang Commun.
        item = capacities[key]
        cost = (item.get("cost") or {}).get("total")
        lines.append(f'{item["name"]} ({item["usage"]}{f", coût {cost}" if cost else ""}) : {item["description"]}')
    return {"nom": f'Variante — {choice["nom"]}', "description": "\n".join(lines)}


def load_ng() -> list[tuple[dict, dict, dict]]:
    """Publish the validated catalogue with its balanced values (``equilibre.json``, see ``equilibrer.py``).

    ``creatures.json`` keeps the 289 original sheets untouched.

    ``catalogue.json`` gives names, tiers and withdrawals: merged sheets become optional variants of
    their target, encounter modules stay playable outside the catalogue, archives are not published.
    """
    folder = Path(__file__).parent / "bestiaire" / "ng"
    def read(name):
        return json.loads((folder / name).read_text(encoding="utf-8"))

    portraits = read("portraits.json")
    variants = read("variantes.json")
    catalogue = read("catalogue.json")
    kept = {item["id"]: item for item in catalogue["creatures"]}
    modules = {item["id"]: item for item in catalogue["sorties"] if item["traitement"] == "MODULE_RENCONTRE"}
    sources = {source["id"]: source for source in read("creatures.json")}
    former = {key: (source["identity"]["nom"], source["identity"]["tier"]) for key, source in sources.items()}
    balanced = read("equilibre.json")
    sources.update({source["id"]: source for source in balanced["creatures"] + balanced["variantes"]})
    entries = []
    for key, source in sources.items():
        row = kept.get(key) or modules.get(key)
        if row is None:
            continue
        identity = source["identity"]
        former_name, former_tier = former[key]
        identity["nom"] = row.get("nom") or row["nomValide"]
        identity["tier"] = row["tier"]
        if key == "squelette":  # The SRD collection already publishes a « Squelette ».
            source["id"] = "squelette-ng"
            identity["nom"] += " (NG)"
        traits = source["passives"]["traits"]
        for merged in row.get("sourcesFusionnees", []):
            traits.append(variant_trait(sources[merged["id"]], {**variants[merged["id"]], "nom": merged["nomValide"]}))
        linked = row.get("modulesRencontre", [])
        if linked:
            traits.append({"nom": "Modules de rencontre", "description": "Fiches séparées, à ajouter au combat : "
                           + ", ".join(item["nomValide"] for item in linked) + "."})
        icon = portraits[key]
        source["portrait"] = f"/bestiaire-assets/ng/{icon}.png"
        npc = complete_custom(source)
        npc["credit"] = icon_credit(icon)
        npc["identity"]["typeCreature"] = npc["identity"].get("typeCreature") or "PNJ"
        npc["identity"]["nomSource"] = "Cardenveil NG" + (" · Composant de rencontre" if key in modules else "")
        npc["source"]["noteEquipement"] = None
        # Presentation only: these three fields are not written to the native JSON.
        npc["ancienNom"] = former_name if former_name != row.get("nom", row.get("nomValide")) else None
        npc["ancienRang"] = TIER_RANKS[former_tier][1] if former_tier != row["tier"] else None
        npc["modules"] = [{"id": item["id"], "nom": item["nomValide"]} for item in linked]
        armor = source["equipment"].get("armure")
        if armor:
            npc["equipment"]["armure"].update(armor)
        entries.append((npc, catalogue_entry(npc), source))
    return entries


def apply_preparation(items: list[tuple[dict, dict, dict]], source: Path = PREPARATION_FILE) -> list[tuple[dict, dict, dict]]:
    """Attach the summary and pictograms prepared in the Forge; the native JSON never carries them.

    Pictograms are matched by capacity name, so a renamed capacity falls back to the default icon.
    """
    prepared = json.loads(source.read_text(encoding="utf-8")) if source.is_file() else {}
    result = []
    for npc, entry, original in items:
        ready = prepared.get(npc["id"])
        # Without a separate native original, npc itself is what gets published as JSON.
        if not ready or original.get("templateId") != "cardenveil-npc":
            result.append((npc, entry, original))
            continue
        npc = copy.deepcopy(npc)
        pictos = ready.get("pictos") or {}
        by_name = {value["name"]: value["icon"] for key, value in pictos.items() if key != "totem"}
        for capacity in npc["capacities"]:
            if by_name.get(capacity["name"]):
                capacity["picto"] = by_name[capacity["name"]]
        if npc.get("totem") and pictos.get("totem", {}).get("name") == npc["totem"].get("nom"):
            npc["totem"]["picto"] = pictos["totem"]["icon"]
        npc["resume"] = ready.get("metadata") or {}
        result.append((npc, catalogue_entry(npc), original))
    return result


def icon_url(item: dict) -> str:
    if item.get("picto"):
        return item["picto"]
    path = match_icon(item.get("name") or item.get("nom", ""), item.get("description", ""))
    return "/pictos/gi/" + path.name


def capacity_label(item: dict) -> str:
    code = item.get("code") or ""
    family = {"N": "Manœuvre", "R": "Assaut"}.get(code[:1])
    return f"{family} {code[1:]}".strip() if family else ""


def catalogue_entry(npc: dict) -> dict:
    """Keep the catalogue payload small: only what cards, filters and the encounter bar need."""
    identity, derived = npc["identity"], npc["derived"]
    return {
        "id": npc["id"], "nom": identity["nom"], "rang": identity["rang"], "rangLabel": identity["rangLabel"],
        "tier": identity.get("tier") or 0, "niveau": identity["niveau"], "typeCreature": identity["typeCreature"],
        "taille": identity["tailleLabel"], "nomSource": identity["nomSource"], "stats": npc["stats"],
        "pvMax": derived["pvMax"], "armure": npc["defense"]["armure"], "mouvement": derived["mouvement"],
        "initiative": derived["initiative"], "equivalentPj": npc["abstract"]["equivalentPj"],
        "ressources": npc["resources"], "pioche": npc["passives"]["pioche"],
        "ruptures": npc["legendaryBreaks"]["nombre"], "portrait": npc["portrait"],
        "capacites": [{"code": item.get("code") or "—", "name": item["name"], "icon": icon_url(item), "category": capacity_label(item), "price": item["cost"]["total"]} for item in npc["capacities"]],
        "pageUrl": f"/bestiaire/{npc['id']}/", "statut": npc["source"]["statut"],
        "aventure": npc["source"].get("aventure"),
        "ancienNom": npc.get("ancienNom"),
        "verified": npc["id"] in verified_ids(),
        **({"resume": npc["resume"]["loreSummary"]} if npc.get("resume", {}).get("loreSummary") else {}),
    }


# --- HTML -------------------------------------------------------------------------------------

NAV = (
    '<header class="site-header"><a class="brand" href="/">CARDENVEIL</a>'
    '<nav><a href="/">Personnages</a><a href="/statistiques/">Statistiques</a><a href="/regles/">Règles & docs</a>'
    '<a href="/atelier/">Atelier</a><a href="/combat/">Combat</a><a href="/initiative/">Initiative</a>'
    '<a href="/bestiaire/">Bestiaire</a><a href="/gm/">Agent MJ</a></nav></header>'
)


def shell(title: str, description: str, body: str, data: dict | list | None = None, *, body_class: str = "") -> str:
    """Wrap bestiary content in the catalogue's shared shell with the bestiary styles and script."""
    payload = ""
    if data is not None:
        payload = ('<script id="bestiaire-data" type="application/json">'
                   + json.dumps(data, ensure_ascii=False).replace("<", "\\u003c") + "</script>")
    return f'''<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} — Cardenveil</title>
<meta name="description" content="{escape(description)}">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/bestiaire.css"></head><body class="{escape(body_class)}">
{NAV}
<main id="app" class="bestiaire-main">{body}</main>
<footer><span>CARDENVEIL</span><p>Bestiaire Cardenveil · Créations originales et adaptations du SRD 5.1 (CC BY 4.0). Pictogrammes adaptés de <a href="/pictos/LICENSES.txt">game-icons.net · CC BY 3.0 et crédits</a>.</p></footer>
{payload}<script src="/bestiaire.js" defer></script></body></html>'''


def stat_grid(stats: dict[str, int], css: str) -> str:
    """Render the four characteristics with the same colour coding as the character pages."""
    return f'<div class="{css}">' + "".join(
        f'<div data-stat="{key}"><small>{label}</small><strong>{stats[key]}</strong><span>Mod. {signed(modifier(stats[key]))}</span></div>'
        for key, label in STAT_LABELS.items()
    ) + "</div>"


def portrait_html(npc: dict, css: str) -> str:
    """Remote illustration with a local fallback: nothing blocks when offline."""
    name, kind = escape(npc["identity"]["nom"]), escape(npc["identity"]["typeCreature"])
    initial = escape(npc["identity"]["nom"][:1].upper())
    fallback = f'<div class="{css} empty bestiaire-fallback" data-type="{kind}"><span>{initial}</span><small>{kind}</small></div>'
    if not npc.get("portrait"):
        return fallback
    return (f'<img class="{css}" src="{escape(npc["portrait"])}" alt="Illustration de {name}" loading="lazy" '
            f'decoding="async" referrerpolicy="no-referrer" data-portrait>' + fallback)


def list_items(values: list) -> str:
    """Join simple lists for inline display."""
    return ", ".join(escape(str(value)) for value in values)


def credit_html(npc: dict) -> str:
    """Attribution required by the free licences of curated images."""
    credit = npc.get("credit")
    if not credit:
        return ""
    if credit["source"].startswith("https://game-icons.net/"):
        return (f'<p class="image-credit"><a href="{escape(credit["source"])}">'
                f'{escape(credit["auteur"])} · {escape(credit["licence"])}</a></p>')
    return (f'<p class="image-credit">{escape(credit.get("titre", "Illustration"))} — {escape(credit.get("auteur", "auteur inconnu"))} · '
            f'{escape(credit["licence"])} · <a href="{escape(credit["source"])}" target="_blank" rel="noopener">Wikimedia Commons</a></p>')


def damage_text(component: dict) -> str:
    """Describe a damage component the way the tracker will roll it."""
    if component["mode"] == "DB":
        text = f'{component["value"]} DB {component.get("damageType", "")}'
        detail = component.get("arme") or (f'crit. {component["critique"]}' if component.get("critique") else "DB")
        return f'{escape(text)} <span class="capacity-note">({escape(detail)})</span>'
    if component["mode"] == "VB":
        return escape(f'{component["value"]}d6 VB {component.get("damageType", "")}')
    return escape(f'{component["value"]} dégâts fixes {component.get("damageType", "")}')


def capacity_html(capacity: dict, weapons: dict[str, dict]) -> str:
    """One capacity card: category badge, cost, resolution data, raw text as fallback."""
    code, cost = capacity.get("code") or "—", capacity["cost"]
    badge_class = "code-at" if code in ("AT", "—") else ("code-r" if code.startswith("R") else "code-n")
    label = capacity_label(capacity)
    price = cost["total"]
    badge = (f'{escape(label)} <b aria-label="Coût {price}">{price}</b>' if price else "Gratuit")
    rows = []
    if capacity.get("damage"):
        weapon_names = {weapons[item["weaponId"]]["nom"] for item in capacity["damage"] if item.get("weaponId") in weapons}
        rows.append(("Dégâts", " + ".join(damage_text(item) for item in capacity["damage"])
                     + (f' <span class="capacity-note">— arme : {list_items(sorted(weapon_names))}</span>' if weapon_names else "")))
    if capacity.get("portee"):
        rows.append(("Portée", escape(capacity["portee"])))
    if capacity.get("zone"):
        rows.append(("Zone", escape(capacity["zone"])))
    if capacity.get("save"):
        save = capacity["save"]
        outcome = save.get("effectOnSuccess") or save.get("effectOnFailure") or ""
        prefix = "réussite : " if save.get("effectOnSuccess") else "échec : "
        rows.append(("Sauvegarde", escape(f'{save["skill"]} DC {save["dc"]} — {prefix}{outcome}')))
    if capacity.get("trigger"):
        rows.append(("Déclencheur", escape(capacity["trigger"])))
    kv = "".join(f"<div><small>{label}</small>{value}</div>" for label, value in rows)
    kv_block = f'<div class="kv capacity-kv">{kv}</div>' if kv else ""
    return (
        f'<article class="data-card capacity"><div class="capacity-head">'
        f'<img class="npc-icon" alt="" src="{icon_url(capacity)}">'
        f'<div><h3>{escape(capacity["name"])}</h3><span class="code-badge {badge_class}">{badge}</span></div>'
        f'</div>{kv_block}'
        f'<div class="rich">{escape(capacity["description"])}</div></article>'
    )


def detail_body(npc: dict, catalogue: dict) -> str:
    """Render the whole creature sheet; empty sections are skipped rather than padded."""
    identity, derived, defense = npc["identity"], npc["derived"], npc["defense"]
    resources = npc["resources"]
    weapons = {weapon["id"]: weapon for weapon in npc["weapons"]}
    npc_id = escape(npc["id"])
    quick = [
        ("PV max", derived["pvMax"]), ("Armure", defense["armure"]), ("Initiative", signed(derived["initiative"])),
        ("Mouvement", f'{derived["mouvement"]} m' if derived["mouvement"] is not None else None),
        ("Zone de contrôle", f'{derived["zoneControle"]} m'), ("Seuil de Miss", derived["seuilMiss"]),
        ("Perception", derived["seuilPerception"]),
        ("Actions · Bonus · Réactions", f'{resources["actions"]} · {resources["bonusActions"]} · {resources["reactions"]}'),
        ("Pioche", npc["passives"]["pioche"]), ("Ruptures légendaires", npc["legendaryBreaks"]["nombre"]),
    ]
    quick_html = "".join(f'<div class="statbox"><small>{label}</small><strong>{escape(str(value))}</strong></div>'
                         for label, value in quick if value is not None)
    chips = "".join(f'<span class="chip {cls}">{escape(text)}</span>' for text, cls in [
        (identity["rangLabel"], f"rank-{identity.get('tier') or 0}"), (f'Niveau {identity["niveau"]}', ""),
        (identity["typeCreature"], ""),
    ] + ([(f'Aventure : {npc["source"]["aventure"]}', "")] if npc["source"].get("aventure") else []) + ([(f'Équivalent {npc["abstract"]["equivalentPj"]} PJ', "")] if npc["abstract"].get("equivalentPj") else [])
       + ([(f'Rang modifié (avant : {npc["ancienRang"]})', "")] if npc.get("ancienRang") else []))
    sections = []
    summary = npc.get("resume") or {}
    summary_cards = [f'<article class="data-card"><h3>{title}</h3><div class="rich">{escape(summary[key])}</div></article>'
                     for key, title in (("loreSummary", "Description"), ("gameplaySummary", "Façon de combattre")) if summary.get(key)]
    if summary.get("difficulty"):
        summary_cards.append('<article class="data-card"><div class="skill-row"><span>Difficulté à jouer pour le MJ</span>'
                             f'<strong>{str(summary["difficulty"]).replace(".", ",")} / 5</strong></div></article>')
    if summary_cards:
        sections.append(("Résumé", "", "".join(summary_cards)))
    passives = npc["passives"]
    passive_cards = [f'<article class="data-card"><h3>{escape(trait["nom"])}</h3><div class="rich">{escape(trait["description"])}</div></article>'
                     for trait in passives["traits"]]
    extras = []
    if passives["sens"]:
        extras.append(("Sens", list_items(passives["sens"])))
    if [mode for mode in passives["modesDeplacement"] if mode != "marche"]:
        extras.append(("Déplacements", list_items(passives["modesDeplacement"])))
    if passives["langues"]:
        extras.append(("Langues", list_items(passives["langues"])))
    if npc["skills"]["maitrisees"]:
        extras.append(("Compétences maîtrisées", list_items(npc["skills"]["maitrisees"])))
    if extras:
        passive_cards.append('<article class="data-card">' + "".join(
            f'<div class="skill-row"><span>{label}</span><strong>{value}</strong></div>' for label, value in extras) + "</article>")
    if passive_cards:
        sections.append(("Passifs", "Traits, sens et déplacements de la créature.", "".join(passive_cards)))
    if npc.get("modules"):
        sections.append(("Modules de rencontre", "Fiches hors catalogue, à ajouter au combat avec cette créature.", "".join(
            f'<article class="data-card"><h3><a href="/bestiaire/{escape(item["id"])}/">{escape(item["nom"])}</a></h3></article>'
            for item in npc["modules"])))
    directive = npc.get("directive") or {}
    if directive.get("description"):
        body = f'<div class="rich">{escape(directive["description"])}</div>'
        if directive.get("prioritesCiblage"):
            body += "<ul>" + "".join(f"<li>{escape(item)}</li>" for item in directive["prioritesCiblage"]) + "</ul>"
        if directive.get("conditionsDefaite"):
            body += f'<div class="skill-row"><span>Défaite</span><strong>{escape(directive["conditionsDefaite"])}</strong></div>'
        sections.append(("Directive", "Comportement tactique de la créature.", f'<article class="data-card">{body}</article>'))
    totem = npc.get("totem") or {}
    if totem.get("nom"):
        sections.append(("Totem", "", f'<article class="data-card"><img class="npc-icon totem-icon" src="{icon_url(totem)}" alt=""><h3>{escape(totem["nom"])}</h3><div class="rich">{escape(totem.get("description", ""))}</div></article>'))
    narrative = npc.get("narrative") or {}
    if narrative:
        sections.append(("Narratif", "", "".join(
            f'<article class="data-card"><h3>{escape(str(key).capitalize())}</h3><div class="rich">{escape(str(value))}</div></article>'
            for key, value in narrative.items() if value)))
    defenses = [(label, values) for label, values in [
        ("Résistances majeures", defense["resistancesMajeures"]), ("Résistances mineures", defense["resistancesMineures"]),
        ("Immunités", defense["immunites"]), ("Immunités aux conditions", defense["immunitesConditions"]),
        ("Vulnérabilités majeures", defense["vulnerabilitesMajeures"]), ("Vulnérabilités mineures", defense["vulnerabilitesMineures"]),
    ] if values]
    if defenses:
        sections.append(("Défenses", "Les immunités de la source sont conservées telles quelles.", '<article class="data-card">' + "".join(
            f'<div class="skill-row"><span>{label}</span><strong>{list_items(values)}</strong></div>' for label, values in defenses) + "</article>"))
    if npc["weapons"]:
        sections.append(("Armes", "Dé, modificateur total (caractéristique incluse), type et propriétés.", "".join(
            f'<article class="data-card"><h3>{escape(weapon["nom"])}</h3>'
            f'<div class="skill-row"><span>Dé</span><strong>{escape(weapon["de"])}{signed(weapon["bonusTotal"])}</strong></div>'
            f'<div class="skill-row"><span>Caractéristique</span><strong>{STAT_LABELS[weapon["caracteristique"]]} ({signed(modifier(npc["stats"][weapon["caracteristique"]]))}) + {weapon["bonusDegats"]}</strong></div>'
            f'<div class="skill-row"><span>Critique</span><strong>{weapon["critique"]}</strong></div>'
            f'<div class="skill-row"><span>Type</span><strong>{list_items(weapon["typeDegats"])}</strong></div>'
            + (f'<div class="skill-row"><span>Propriétés</span><strong>{list_items(weapon["proprietes"])}</strong></div>' if weapon["proprietes"] else "")
            + "</article>" for weapon in npc["weapons"])))
    for usage, title, intro in [
        ("Action", "Actions", ""),
        ("Bonus Action", "Bonus Actions", "Capacités utilisables avec une Bonus Action."),
        ("Réaction", "Réactions", "Déclencheur indiqué quand la source le précise."),
        ("Action légendaire", "Actions légendaires", ""),
    ]:
        items = [capacity for capacity in npc["capacities"] if capacity["usage"] == usage]
        if items:
            sections.append((title, intro, "".join(capacity_html(item, weapons) for item in items)))
    equipment = npc["equipment"]["armure"]
    if equipment["nom"] or npc["source"].get("noteEquipement"):
        sections.append(("Équipement", "Équipement récupérable d'après la fiche source.", '<article class="data-card">'
                         + (f'<div class="skill-row"><span>Armure</span><strong>{escape(equipment["nom"])} — passive {equipment["valeur"]}, déflexion {equipment["deflexion"]}</strong></div>' if equipment["nom"] else "")
                         + (f'<div class="rich">{escape(npc["source"]["noteEquipement"])}</div>' if npc["source"].get("noteEquipement") else "")
                         + "</article>"))
    panels = "".join(
        f'<section class="panel"><h2>{escape(title)}</h2>' + (f'<p class="panel-intro">{escape(intro)}</p>' if intro else "")
        + f'<div class="content-grid">{content}</div></section>' for title, intro, content in sections)
    abstract = npc["abstract"]
    budget = abstract.get("budgetOffensif") or {}
    gm_rows = [] if not budget.get("global") else [
        ("Équivalent PJ", abstract.get("equivalentPj")), ("Budget de vitalité initial", abstract.get("budgetVitalite")),
        ("PV après corrections", abstract.get("pvFinaux")),
        ("Budget offensif", f'{budget["global"]}d6 — A {budget["action"]}d6 · BA {budget["bonusAction"]}d6 · R {budget["reaction"]}d6 (R pondérées à 50 %)'),
    ]
    gm_html_extra = ""
    if abstract.get("corrections"):
        gm_rows.append(("Corrections de vitalité", ", ".join(f"{key} {value}" for key, value in abstract["corrections"].items())))
    gm_html = "".join(f'<div class="skill-row"><span>{label}</span><strong>{escape(str(value))}</strong></div>' for label, value in gm_rows if value is not None)
    if abstract.get("ecartsCapacites"):
        gm_html += '<table class="audit-table"><thead><tr><th>Capacité</th><th>Niveau</th><th>Cible d6</th><th>Réel d6</th><th>Écart</th></tr></thead><tbody>' + "".join(
            f'<tr><td>{escape(row["name"])}</td><td>{escape(row["tier"])}</td><td>{row["cibleD6"]}</td><td>{row["reelD6"]}</td><td>{row["ecartD6"]:+}</td></tr>'
            for row in abstract["ecartsCapacites"]) + "</tbody></table>"
    if abstract.get("pointsDeRevue"):
        gm_html += '<p class="panel-intro">Points de revue : ' + list_items(abstract["pointsDeRevue"]) + "</p>"
    source = npc["source"]
    gm_panel = "" if not gm_rows else (
        '<details class="data-card gm-panel"><summary>Profil abstrait et notes de conversion (MJ)</summary>'
        f'<p class="panel-intro">Profil de conception, pas des règles validées. Statut : {escape(source["statut"])}.</p>{gm_html}'
        + (f'<p class="panel-intro">Source : {escape(source["nom"])} (CR {source["cr"]}), {escape(source["corpus"])}. {escape(source.get("licence") or ATTRIBUTION)}</p>' if source.get("cr") is not None else "")
        + "</details>"
    )
    verified = npc["id"] in verified_ids()
    actions = (
        f'<label class="verified-toggle button"><input type="checkbox" data-verify="{npc_id}"'
        f'{" checked disabled" if verified else ""}> Vérifiée</label>'
        f'<button type="button" class="button primary" data-add="{npc_id}" data-name="{escape(identity["nom"])}">Ajouter à la rencontre</button>'
        f'<a class="button" href="/initiative/?pnj={npc_id}">Ouvrir seul dans Initiative</a>'
        + ("" if npc.get("sansPdf") else f'<a class="button" href="/print.html?creature={npc_id}&amp;v=2">Fiche PDF</a>')
        + f'<a class="button" download href="/data/bestiaire/{npc_id}.json">JSON natif</a>'
        + (f'<a class="button" download href="/data/bestiaire/improved-initiative/{npc_id}.json">JSON Improved Initiative</a>'
           if npc["source"]["statut"] != "Création MJ" else "")
    )
    return (
        f'<a class="detail-back" href="/bestiaire/">← Tout le bestiaire</a>'
        f'<section class="hero bestiaire-hero"><div class="bestiaire-portrait">{portrait_html(npc, "hero-portrait")}{credit_html(npc)}</div><div class="hero-main"><div class="hero-top"><div>'
        f'<span class="eyebrow">Bestiaire · {escape(identity["rangLabel"])}</span><h1>{escape(identity["nom"])}</h1>'
        f'<div class="identity">{escape(identity["tailleLabel"] or "")} · {escape(identity["typeCreature"])} · d’après {escape(identity["nomSource"])}{" · anciennement " + escape(npc["ancienNom"]) if npc.get("ancienNom") else ""}</div>'
        f'<div class="tag-row">{chips}</div></div><div class="actions">{actions}</div></div>'
        f'{stat_grid(npc["stats"], "detail-stats")}<div class="quick-stats bestiaire-quick">{quick_html}</div></div></section>'
        f'{panels}{gm_panel}'
    )


def catalogue_body(entries: list[dict]) -> str:
    """Server-rendered skeleton; the script fills filters and cards from the embedded data."""
    ranks = sorted({(entry["tier"], entry["rangLabel"]) for entry in entries})
    chips = "".join(f'<button type="button" class="chip" data-rank="{tier}" aria-pressed="false">{escape(label)}</button>' for tier, label in ranks)
    types = sorted({entry["typeCreature"] for entry in entries}, key=lambda value: unicodedata.normalize("NFKD", value))
    options = "".join(f'<option value="{escape(value)}">{escape(value)}</option>' for value in types)
    fallback = "".join(
        f'<li><a href="{escape(entry["pageUrl"])}">{escape(entry["nom"])}</a> — {escape(entry["rangLabel"])}, niveau {entry["niveau"]}, {entry["pvMax"]} PV</li>'
        for entry in entries)
    return (
        '<section aria-labelledby="bestiaire-title"><div class="catalog-heading"><div><span class="eyebrow">Bestiaire Cardenveil</span>'
        f'<h1 id="bestiaire-title">Créatures et adversaires</h1><p class="lede">{len(entries)} fiches de créatures et modules de rencontre, prêtes pour l’outil Initiative. '
        'Choisissez vos créatures, composez la rencontre puis ouvrez-la dans Initiative.</p></div><a class="button" href="/pdfs/bestiaire.zip" download>Fiches PDF · ZIP</a></div>'
        '<div class="toolbar catalog-filters bestiaire-filters"><label>Rechercher<input id="search" type="search" placeholder="Ex. dragon, gobelin, foudre…"></label>'
        f'<label>Type<select id="type-filter"><option value="">Tous les types</option>{options}</select></label>'
        '<label>Trier<select id="sort"><option value="rank">Rang puis niveau</option><option value="name">Nom A → Z</option><option value="level">Niveau décroissant</option><option value="hp">PV décroissants</option></select></label>'
        '<button id="reset-search" type="button">Réinitialiser</button></div>'
        f'<div class="tag-row rank-filters" aria-label="Filtrer par rang">{chips}</div>'
        '<p class="count" id="count" role="status"></p><div class="grid bestiaire-grid" id="grid">'
        f'<noscript><ul class="bestiaire-fallback-list">{fallback}</ul></noscript></div></section>'
    )


ILLUSTRATIONS = Path(__file__).resolve().parent / "bestiaire" / "images.json"


def apply_illustrations(items: list[tuple[dict, dict, dict]]) -> list[tuple[dict, dict, dict]]:
    """Use the curated, non-AI, freely licensed local images; drop the unverified remote ones.

    Hand-made custom portraits (/bestiaire-assets/…) are kept. Creatures without a curated image
    fall back to the local silhouette.
    """
    curated = json.loads(ILLUSTRATIONS.read_text(encoding="utf-8")) if ILLUSTRATIONS.is_file() else {}
    icons = json.loads(ILLUSTRATIONS.with_name("pictogrammes.json").read_text(encoding="utf-8"))
    tints = json.loads(ILLUSTRATIONS.with_name("teintes.json").read_text(encoding="utf-8"))
    validated = verified_ids()
    result = []
    for npc, _entry, original in items:
        picture = curated.get(npc["id"])
        icon = icons.get(npc["id"])
        if str(npc.get("portrait") or "").startswith("/bestiaire-assets/forge/"):
            pass  # Portrait published from the Forge: always kept.
        elif icon and npc["id"] not in validated:
            npc["portrait"] = f"/bestiaire-assets/ng/{icon}.png"
            npc["credit"] = icon_credit(icon)
        elif picture:
            npc["portrait"] = picture["file"]
            npc["credit"] = picture
        elif not str(npc.get("portrait") or "").startswith("/bestiaire-assets/"):
            npc["portrait"] = None
        tint = tints.get(npc["id"])
        if tint and npc["id"] not in validated and (npc["portrait"] or "").startswith("/bestiaire-assets/ng/"):
            npc["portrait"] = npc["portrait"].removesuffix(".png") + f"--{tint}.png"
            npc["credit"]["licence"] += " · mise en couleur"
            if original.get("templateId") == "cardenveil-npc":
                original = {**original, "portrait": npc["portrait"]}
        result.append((npc, catalogue_entry(npc), original))
    return result


def write_bestiary(public: Path, source: Path, images: Path, notes: Path | None = None) -> list[dict]:
    """Generate data files and pages; return the catalogue entries."""
    items = load_bestiary(source, images, notes) + load_custom()
    adventures = Path(__file__).resolve().parent / "bestiaire" / "aventures"
    for folder in sorted(adventures.iterdir()) if adventures.is_dir() else []:
        if (folder / "index.json").is_file():
            items += load_bestiary(folder, folder / "images.json")
    items += load_ng()
    if len({npc["id"] for npc, _, _ in items}) != len(items):
        raise ValueError("Identifiant en double dans le bestiaire")
    items = apply_preparation(apply_illustrations(merge_forge(items)))
    from bestiary_pdf import export_collection
    export_collection([item for item in items if not item[0].get("sansPdf")], public)
    data_dir = public / "data" / "bestiaire"
    original_dir = data_dir / "improved-initiative"
    shutil.rmtree(data_dir, ignore_errors=True)
    original_dir.mkdir(parents=True)
    published = {npc["id"] for npc, _, _ in items}
    for page in (public / "bestiaire").glob("*/index.html"):  # Generated pages of withdrawn creatures.
        if page.parent.name not in published:
            shutil.rmtree(page.parent)
    entries = []
    natives = []
    for npc, entry, original in items:
        native = original if original.get("templateId") == "cardenveil-npc" else npc
        natives.append(native)
        (data_dir / f"{npc['id']}.json").write_text(json.dumps(native, ensure_ascii=False, indent=1), encoding="utf-8")
        if native is npc:
            (original_dir / f"{npc['id']}.json").write_text(json.dumps(original, ensure_ascii=False, indent=2), encoding="utf-8")
        page = public / "bestiaire" / npc["id"] / "index.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        description = f'{npc["identity"]["nom"]} — {npc["identity"]["rangLabel"]}, niveau {npc["identity"]["niveau"]}, fiche PNJ Cardenveil.'
        page.write_text(shell(npc["identity"]["nom"], description, detail_body(npc, entry), entry, body_class="bestiaire-detail"), encoding="utf-8")
        entries.append(entry)
    (data_dir / "index.json").write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Toutes les fiches natives en un seul fichier : la Forge les charge en une requête.
    (data_dir / "all.json").write_text(json.dumps(natives, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (data_dir / "ATTRIBUTION.txt").write_text(ATTRIBUTION + "\n", encoding="utf-8")
    (public / "bestiaire" / "index.html").write_text(
        shell("Bestiaire", f"{len(entries)} créatures et composants de rencontre Cardenveil, à ajouter dans Initiative.",
              catalogue_body(entries), entries, body_class="bestiaire-catalogue"),
        encoding="utf-8")
    return entries


def integrate_bestiaire_page(public: Path) -> None:
    """Add the Bestiaire entry after Initiative in every generated header, idempotently."""
    for path in public.rglob("*.html"):
        parts = set(path.relative_to(public).parts)
        if {"assets", "atelier", "combat", "initiative", "bestiaire"} & parts:
            continue
        html = path.read_text(encoding="utf-8")
        english = path.relative_to(public).parts[:1] == ("en",)
        label = "Bestiary" if english else "Bestiaire"

        def update(match: re.Match, label: str = label) -> str:
            header = match.group(0)
            if 'href="/bestiaire/"' not in header:
                link = f'<a href="/bestiaire/">{label}</a>'
                header = re.sub(r'(<a\b[^>]*href="/initiative/"[^>]*>.*?</a>)',
                                lambda found: found.group(1) + link, header, count=1)
            return header

        updated = re.sub(r"<header\b.*?</header>", update, html, flags=re.S)
        if updated != html:
            path.write_text(updated, encoding="utf-8")
