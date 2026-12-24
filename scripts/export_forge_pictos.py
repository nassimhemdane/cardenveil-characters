# ruff: noqa: E501
"""Export the pictogram index used by the Forge's picto picker.

Source: ``web/public/pictos/gi/*.svg`` (game-icons.net, CC BY 3.0) and ``web/public/pictos/mapping.json``
(the abilities each icon already illustrates on the site). Each icon gets French and English keywords
so the picker can be searched in both languages.

When the annotated library of picto_model is available (``export_site_table.py``), the script also writes
``web/public/pictos/library.json``: every medieval-fantasy icon of the bank with its label, category, keywords
and the ontology concepts the model finds closest. The picker loads that file on demand.

    py -3.11 scripts/export_forge_pictos.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PICTOS = ROOT / "web" / "public" / "pictos"
OUTPUT = ROOT / "web" / "atelier-app" / "src" / "forge" / "reference" / "pictos.generated.json"
ANNOTATED = Path("D:/Cardenveil/pictos/extra/library_annotated.json")
LIBRARY = PICTOS / "library.json"

# English icon words → French search words (hand-written; the icon names are English).
FRENCH = {
    "sword": "épée", "swords": "épées", "axe": "hache", "hammer": "marteau", "mace": "masse", "bow": "arc",
    "arrow": "flèche", "shield": "bouclier", "helmet": "casque", "armor": "armure", "gear": "équipement",
    "fire": "feu", "flame": "flamme", "flaming": "enflammé", "ice": "glace", "frozen": "gelé", "frost": "givre",
    "lightning": "foudre", "storm": "tempête", "thunder": "tonnerre", "water": "eau", "wave": "vague",
    "earth": "terre", "stone": "pierre", "boulder": "rocher", "wind": "vent", "air": "air", "cloud": "nuage",
    "smoke": "fumée", "steam": "vapeur", "eruption": "éruption", "explosion": "explosion", "burst": "éclat",
    "blast": "souffle", "breath": "souffle", "spell": "sort", "magic": "magie", "wizard": "mage",
    "witch": "sorcière", "warlock": "sorcier", "rune": "rune", "crystal": "cristal", "gem": "gemme",
    "orb": "orbe", "aura": "aura", "ghost": "fantôme", "skull": "crâne", "skeleton": "squelette",
    "zombie": "zombie", "bone": "os", "blood": "sang", "bloody": "sanglant", "heart": "cœur",
    "broken": "brisé", "shattered": "brisé", "cracked": "fissuré", "eye": "œil", "eyes": "yeux",
    "blindfold": "bandeau", "hidden": "caché", "invisible": "invisible", "mask": "masque", "face": "visage",
    "brain": "cerveau", "mind": "esprit", "lobe": "cerveau", "claw": "griffe", "claws": "griffes",
    "bird": "oiseau", "wing": "aile", "feathered": "plume", "harpy": "harpie", "owl": "hibou",
    "bear": "ours", "wolf": "loup", "dragon": "dragon", "beetle": "scarabée", "fish": "poisson",
    "turtle": "tortue", "tortoise": "tortue", "kraken": "kraken", "tentacle": "tentacule", "snake": "serpent",
    "spider": "araignée", "cat": "chat", "dog": "chien", "horse": "cheval", "centaur": "centaure",
    "ram": "bélier", "badger": "blaireau", "seal": "phoque", "swallow": "hirondelle",
    "teleport": "téléportation", "jump": "saut", "leap": "bond", "leapfrog": "saut", "dash": "ruée",
    "run": "course", "hiking": "marche", "trail": "piste", "push": "pousser", "pull": "tirer", "grab": "saisir",
    "chain": "chaîne", "chains": "chaînes", "lock": "verrou", "barrier": "barrière", "wall": "mur",
    "rempart": "rempart", "dome": "dôme", "column": "colonne", "pillar": "pilier", "shrine": "sanctuaire",
    "altar": "autel", "sun": "soleil", "solar": "solaire", "moon": "lune", "star": "étoile", "time": "temps",
    "hourglass": "sablier", "spiral": "spirale", "swirl": "tourbillon", "ink": "encre", "potion": "potion",
    "flask": "fiole", "drinking": "boire", "meal": "repas", "mushroom": "champignon", "mushrooms": "champignons",
    "tree": "arbre", "leaf": "feuille", "flower": "fleur", "flowers": "fleurs", "vines": "lianes",
    "sprout": "pousse", "grass": "herbe", "bonsai": "bonsaï", "music": "musique", "musical": "musique",
    "notes": "notes", "song": "chant", "howl": "hurlement", "trumpet": "trompette", "flute": "flûte",
    "whistle": "sifflet", "microphone": "micro", "lips": "lèvres", "tongue": "langue", "ear": "oreille",
    "laugh": "rire", "drama": "théâtre", "theater": "théâtre", "curtains": "rideau", "juggler": "jongleur",
    "carnival": "carnaval", "dice": "dé", "card": "carte", "cards": "cartes", "spades": "pique",
    "hearts": "cœur", "diamonds": "carreau", "clubs": "trèfle", "king": "roi", "queen": "reine",
    "tarot": "tarot", "magician": "magicien", "devil": "diable", "hanged": "pendu", "crown": "couronne",
    "thorns": "épines", "cursed": "maudit", "curse": "malédiction", "poison": "poison", "plague": "peste",
    "doctor": "docteur", "medical": "soin", "drip": "perfusion", "life": "vie", "balance": "équilibre",
    "death": "mort", "grave": "tombe", "prisoner": "prisonnier", "convict": "condamné", "guards": "gardes",
    "army": "armée", "meeple": "pion", "chessboard": "échiquier", "target": "cible", "crosshair": "visée",
    "bolt": "éclair", "charged": "chargé", "saber": "sabre", "katana": "katana", "backstab": "poignarder",
    "assassin": "assassin", "hooded": "capuche", "bomb": "bombe", "anvil": "enclume", "impact": "impact",
    "gauntlet": "gantelet", "fist": "poing", "hand": "main", "skeletal": "squelettique", "weight": "poids",
    "resize": "taille", "flip": "retourner", "mirror": "miroir", "double": "double", "duality": "dualité",
    "shrug": "hausser", "tired": "fatigué", "angry": "colère", "worried": "inquiet", "silenced": "silence",
    "sound": "son", "ally": "allié", "golem": "golem", "creature": "créature", "imp": "diablotin",
    "mound": "tertre", "trunk": "tronc", "spiked": "piquant", "jaws": "mâchoires", "insect": "insecte",
    "fossil": "fossile", "igloo": "igloo", "polar": "polaire", "sea": "mer", "drowning": "noyade",
    "fountain": "fontaine", "bamboo": "bambou", "balloon": "ballon", "shop": "boutique", "money": "argent",
    "ring": "anneau", "necklace": "collier", "pendant": "pendentif", "earrings": "boucles",
    "wheel": "roue", "lever": "levier", "cog": "rouage", "trebuchet": "trébuchet", "chariot": "char",
    "tent": "tente", "shoes": "chaussures", "foot": "pied", "plaster": "plâtre", "lungs": "poumons",
    "cursor": "curseur", "signs": "panneaux", "direction": "direction", "download": "télécharger",
    "extraction": "extraction", "floating": "flottant", "energy": "énergie", "silhouette": "silhouette",
    "spin": "tourner", "black": "noir", "hole": "trou", "bolas": "bolas", "harpoon": "harpon",
    "knot": "nœud", "string": "fil", "sewing": "couture", "priest": "prêtre", "sword-altar": "autel",
    "fjell": "montagne", "pyramid": "pyramide", "human": "humain", "ghost-ally": "allié spectral",
    "frankenstein": "créature", "love": "amour", "fluffy": "duveteux", "trefoil": "trèfle",
    "ice-bolt": "trait de glace", "mine": "mine", "smoking": "fumé", "bowl": "bol", "butterfly": "papillon",
    "ginkgo": "ginkgo", "chanterelles": "chanterelles", "cluster": "amas", "pile": "tas", "spy": "espion",
    "heraldic": "héraldique", "griffin": "griffon", "triquetra": "triquetra", "eye-of-horus": "œil d'horus",
    "warlock-eye": "œil maudit", "lightning-bow": "arc de foudre", "fire-axe": "hache de feu",
    "thrust": "estoc", "bend": "courbe", "dodge": "esquive", "jump-across": "bond", "fire-dash": "ruée de feu",
    "flame-spin": "tourbillon de feu", "frontal": "frontal", "ground": "sol", "gem-pendant": "pendentif",
    "cloud-download": "nuage", "perspective": "perspective", "six": "six", "five": "cinq", "faces": "faces",
    "volleyball": "ballon", "ball": "balle", "golf": "golf", "flag": "drapeau", "take": "prendre",
    "tally": "compte", "mark": "marque", "old": "ancien", "fire-gem": "gemme de feu", "hair": "cheveux",
    "strands": "mèches", "heart-necklace": "collier", "round": "rond", "bubbling": "bouillonnant",
    "fizzing": "pétillant", "blob": "masse", "cursed-star": "étoile maudite", "life-in-the-balance": "vie en balance",
}


def words(name: str) -> list[str]:
    return [part for part in re.split(r"[-_ ]+", name.lower()) if part and not part.isdigit()]


def french_words(english: list[str], name: str) -> set[str]:
    return {FRENCH[word] for word in [*english, name] if word in FRENCH}


def export_library() -> None:
    icons = []
    for icon in json.loads(ANNOTATED.read_text(encoding="utf-8"))["icons"]:
        if not icon["fantasy"]:
            continue
        author, name = icon["ref"].split("/")
        english = words(icon.get("name", name))
        keywords = {*english, *french_words(english, name), *icon.get("keywords_fr", []), *icon["concept_labels"]}
        entry = {"id": f"{author}--{name}", "keywords": sorted(keywords), "concepts": icon["concepts"]}
        if "label_fr" in icon:
            entry |= {
                "label": icon["label_fr"],
                "author": icon["author"],
                "category": icon["category"],
                "source": icon["source"],
                "credit": f"{icon['label_fr']} — {icon['author']}, {icon['collection']} ({icon['license']})",
            }
        icons.append(entry)
    icons.sort(key=lambda entry: ("label" not in entry, entry["id"]))
    LIBRARY.write_text(json.dumps({"icons": icons}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {LIBRARY.relative_to(ROOT)} ({len(icons)} icônes)")


def main() -> None:
    mapping = json.loads((PICTOS / "mapping.json").read_text(encoding="utf-8"))
    used_by: dict[str, list[str]] = {}
    for character in mapping.get("characters", {}).values():
        for entry in character.values():
            if isinstance(entry, dict) and entry.get("icon"):
                used_by.setdefault(entry["icon"], []).append(str(entry.get("name", "")))
    icons = []
    for path in sorted((PICTOS / "gi").glob("*.svg")):
        author, _, name = path.stem.partition("--")
        english = words(name)
        french = sorted(french_words(english, name))
        url = f"/pictos/gi/{path.name}"
        icons.append({
            "id": path.stem,
            "file": url,
            "label": name.replace("-", " "),
            "author": author,
            "keywords": sorted(set(english) | set(french)),
            "usedFor": sorted(set(used_by.get(url, [])))[:6],
            "credit": f"{name.replace('-', ' ')} — {author}, game-icons.net (CC BY 3.0)",
        })
    OUTPUT.write_text(json.dumps({
        "source": "web/public/pictos/gi (scripts/export_forge_pictos.py)",
        "license": "game-icons.net — CC BY 3.0",
        "icons": icons,
    }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} ({len(icons)} icônes)")
    if ANNOTATED.is_file():
        export_library()


if __name__ == "__main__":
    main()
