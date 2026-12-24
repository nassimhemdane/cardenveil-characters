"""Local V0.4 vocabulary + retrieval from the annotated PJ icon collection."""

import json
import re
import unicodedata
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "web/public"
ICONS = PUBLIC / "pictos/gi"


def tokens(text):
    text = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode()
    return {word.removesuffix("s") for word in re.findall("[a-z]{3,}", text.lower())} - {
        "une",
        "de",
        "le",
        "par",
        "avec",
        "sur",
        "attaque",
        "simple",
        "renforce",
        "pour",
        "degat",
        "cible",
        "creature",
        "dan",
        "que",
        "porte",
        "portee",
        "plu",
        "son",
        "elle",
    }


# Local aliases for the bestiary's most frequent natural weapons and spells.
ALIASES = {
    "lacération griffure": "claw-slashes",
    "empalement": "spear-hook",
    "opportunité riposte": "quick-slash",
    "détonation explosion": "mine-explosion",
    "parade bouclier": "roman-shield",
    "éruption": "burst-blob",
    "esquive évasion": "dodge",
    "secondaire": "spinning-sword",
    "morsure machoires crocs": "shark-jaws",
    "griffes griffe": "claw-slashes",
    "epee cimeterre lame": "bloody-sword",
    "dague couteau": "plain-dagger",
    "lance javelot": "spear-hook",
    "arc arbalete": "lightning-bow",
    "masse marteau massue": "3d-hammer",
    "hache": "magic-axe",
    "feu flammes": "flame-spin",
    "glace froid": "ice-bolt",
    "foudre eclair foudroyantes foudroyants": "lightning-storm",
    "acide poison empoisonne venin": "poison-bottle",
    "souffle": "dragon-breath",
    "tentacule": "kraken-tentacle",
    "ronces infestation": "curling-vines",
    "epines epineuse": "crown-of-thorns",
    "drain": "death-skull",
    "terrifiante peur": "worried-eyes",
    "bouclier": "roman-shield",
}


@lru_cache(maxsize=1)
def vocabulary():
    concepts = json.loads(
        (ROOT / "Ontologies/cardenveil_ontology_v0.4/themes_visual.json").read_text("utf8")
    )
    index = defaultdict(set)
    for c in concepts["concepts"]:
        # Les concepts de la V0.4.1 servent à l'annotation : ici, ils déplaceraient des icônes déjà publiées.
        if c.get("kind") == "group" or c.get("added_in") == "0.4.1":
            continue
        for word in tokens([*c["label"].values(), *c.get("aliases", [])]):
            index[word].add(c["id"])
    return index


def features(text):
    words = tokens(text)
    return words | {concept for word in words for concept in vocabulary()[word]}


@lru_cache(maxsize=1)
def library():
    files = {path.stem.split("--")[-1]: path for path in sorted(ICONS.glob("*.svg"))}
    samples = [(features(name), path) for name, path in files.items()]
    mapping = json.loads((PUBLIC / "pictos/mapping.json").read_text("utf8"))
    for entries in mapping["characters"].values():
        for item in entries.values():
            path = ICONS / Path(item["icon"]).name
            if path.is_file():
                samples.append((features(item["name"]), path))
    return files, samples


# Exact names take priority when a generic word (e.g. « projection ») is ambiguous.
NAMED_ICONS = {
    "Totems assimilés (conditionnels)": "drama-masks",
    "Épée sacrée": "sword-altar",
    "Pluie d'épées sacrées": "sword-array",
    "Lévitation": "floating-ghost",
    "Projection télékinétique": "push",
    "Projection d'objets": "trebuchet",
    "Charme": "heart-necklace",
    "Vol de membre": "skeletal-hand",
    "Attaque physique du pélican": "shoebill-stork",
    "Regard paralysant": "warlock-eye",
    "Morsure du dragon": "spiked-dragon-head",
    "Soin alchimique": "bubbling-flask",
    "Agrippement": "grab",
    "Entrée dans un pélican": "portal",
    "Transport par pélicans": "feathered-wing",
    "Projection draconique": "dragon-breath",
    "Téléportation vers une lance": "teleport",
}


@lru_cache(maxsize=8192)
def match_icon(name, description):
    files, samples = library()
    if NAMED_ICONS.get(name) in files:
        return files[NAMED_ICONS[name]]
    title, body = features(name), features(description)
    direct = [
        files[icon]
        for aliases, icon in ALIASES.items()
        if icon in files and title & tokens(aliases)
    ]
    if direct:
        return direct[0]

    def score(sample):
        keys = sample[0]
        return (5 * len(title & keys) + len(body & keys)) / max(1, len(keys)) ** 0.5

    best = max(samples, key=score)
    return best[1] if score(best) else files["battle-gear"]
