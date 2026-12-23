"""Generate the data of the Forge's "ability from text" assistant (task `ability` of functions/api/forge-ai.js).

Gemini translates a free-text ability into the Cardenveil formalism: the universal ability schema of the
V0.4 ontology (ability.universal.schema.json, profile `cardenveil`), checked afterwards without any model.

Outputs:
- functions/_lib/forge-ability-data.js: compact grammar generated from the schema, Cardenveil vocabulary
  (rules.json / profiles.json / mechanics.json), worked examples (validated by validate_v03.py), the schema
  itself (for the server-side validator) and a few published abilities as style references;
- web/atelier-app/src/forge/reference/ontology-labels.generated.json: French labels for the Forge's
  "formal reading" of an ability.

    D:\Cardenveil\spell_benchmark\env\Scripts\python.exe -X utf8 scripts/export_forge_ability.py   (jsonschema requis pour validate_v03.py)
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ONTOLOGY = ROOT / "Ontologies" / "cardenveil_ontology_v0.4"
OUTPUT = ROOT / "functions" / "_lib" / "forge-ability-data.js"
LABELS = ROOT / "web" / "atelier-app" / "src" / "forge" / "reference" / "ontology-labels.generated.json"
CHARACTERS = ROOT / "web" / "public" / "data" / "characters.json"
STYLE_EXAMPLES = [("agaric", 1), ("aiden-grim", 2), ("amethyste", 1), ("afreaux-shaufeois", 3), ("aldric", 2)]
TOTEM_EXAMPLES = ["linraj", "foist", "nyx", "aziel", "claclown"]
COMMON = {"kind", "id", "note", "duration", "stacking", "condition", "scope_ref"}

load = lambda name: json.loads((ONTOLOGY / name).read_text(encoding="utf-8"))


def generate_grammar(schema: dict, mechanics: dict) -> str:
    properties = {item["id"] for item in mechanics["properties"]}
    events = {item["id"] for item in mechanics["events"]}
    definitions = schema["$defs"]

    def show(node: dict) -> str:
        if "$ref" in node:
            return node["$ref"].rsplit("/", 1)[-1]
        if "const" in node:
            return json.dumps(node["const"], ensure_ascii=False)
        if "enum" in node:
            values = set(node["enum"])
            if values <= properties and len(values) > 20:
                return "<propriété>"
            if values <= events and len(values) > 20:
                return "<événement>"
            if len(values) > 40:
                return "<concept>"
            return "|".join(json.dumps(value, ensure_ascii=False) if value is None else str(value) for value in node["enum"])
        if "oneOf" in node:
            return " | ".join(show(branch) for branch in node["oneOf"])
        kind = node.get("type")
        if kind == "array":
            return f"[{show(node.get('items', {}))}]"
        if kind == "object" or "properties" in node:
            if "properties" not in node:
                extra = node.get("additionalProperties")
                return f"{{<clé>: {show(extra)}}}" if isinstance(extra, dict) else "{…}"
            required = set(node.get("required", []))
            fields = [f"{key}{'' if key in required else '?'}: {show(value)}" for key, value in node["properties"].items()]
            return "{" + ", ".join(fields) + "}"
        if isinstance(kind, list):
            return "|".join(kind)
        return kind or "valeur"

    lines = [
        "capacité := {name: string, activation: activation, parameters: [parameter], program: node, unresolved: [string], families: [famille]}",
        "",
    ]
    for name, definition in definitions.items():
        if name in {"effect", "node", "theme_assertion"}:
            continue
        lines.append(f"{name} := {show(definition)}")
    lines.append("")
    lines.append("node := effect | " + " | ".join(
        f"{branch['properties']['kind']['const']}" for branch in definitions["node"]["oneOf"] if "properties" in branch))
    for branch in definitions["node"]["oneOf"]:
        if "properties" in branch:
            lines.append(f"  node[kind={branch['properties']['kind']['const']}] := {show(branch)}")
    lines.append("")
    lines.append("effect := {kind: \"effect\", id: string, operation: <opération>, target: selector, … } ; champs communs facultatifs : "
                 "note?: string, duration?: duration, stacking?: …, condition?: predicate, scope_ref?: string")
    for branch in definitions["effect"]["oneOf"]:
        operation = branch["properties"]["operation"]["const"]
        required = set(branch.get("required", []))
        fields = [f"{key}{'' if key in required else '?'}: {show(value)}"
                  for key, value in branch["properties"].items() if key not in COMMON | {"operation"}]
        lines.append(f"  effect[operation={operation}] := {{{', '.join(fields)}}}")
    return "\n".join(lines)


def vocabulary(rules: dict, profiles: dict, mechanics: dict) -> str:
    domains = profiles["cardenveil"]["domains"]
    by_id = lambda items: {item["id"]: item for item in items}
    conditions, elemental = by_id(rules["conditions"]), by_id(rules["elemental_states"])
    damage, attributes, skills, actions = by_id(rules["damage_types"]), by_id(rules["attributes"]), by_id(rules["skills"]), by_id(rules["actions"])

    def describe(item: dict | None, *keys: str) -> str:
        if not item:
            return ""
        parts = [str(item.get(key)) for key in keys if item.get(key)]
        aliases = ", ".join(item.get("aliases", [])[:4])
        return " — " + " ; ".join(parts) + (f" (alias : {aliases})" if aliases else "")

    lines = ["Termes du profil `cardenveil` : {\"profile\": \"cardenveil\", \"domain\": <domaine>, \"id\": <id>}. Aucun autre id n'est valide."]
    sections = [
        ("damage", damage, ("fr", "definition")), ("state", conditions, ("fr", "definition")),
        ("elemental_state", elemental, ("fr", "note")), ("attribute", attributes, ("fr",)), ("skill", skills, ("fr", "attribute")),
        ("action", actions, ("fr", "definition")), ("resource", {}, ()), ("rule", {}, ()),
    ]
    for domain, items, keys in sections:
        lines.append(f"\n## domaine {domain}")
        for identifier in domains[domain]:
            lines.append(f"- {identifier}{describe(items.get(identifier), *keys)}")
    lines.append("\n## Opérations (effect.operation)")
    for item in mechanics["operations"]:
        lines.append(f"- {item['id']} — {item['fr']} : {item.get('definition', '')}")
    lines.append("\n## Propriétés (<propriété>)")
    for item in mechanics["properties"]:
        unit = f", {item['unit']}" if item.get("unit") else ""
        lines.append(f"- {item['id']} — {item['fr']} ({item['value_type']}{unit})")
    lines.append("\n## Événements (<événement>)")
    for item in mechanics["events"]:
        lines.append(f"- {item['id']} — {item['fr']}")
    lines.append("\n## Familles : " + ", ".join(f"{item['id']} ({item.get('fr', item['id'])})" for item in mechanics["families"]))
    lines.append("\n## Règles locales Cardenveil")
    for note in rules["rules_notes"]:
        lines.append(f"- {note['id']} : {note['text']}")
    return "\n".join(lines)


T = lambda domain, identifier: {"profile": "cardenveil", "domain": domain, "id": identifier}
C = lambda value: {"kind": "constant", "value": value}

# Worked examples written for this prompt (not taken from the published characters), checked by validate_v03.py.
EXAMPLES = [
    {
        "text": "Je projette une vague de sang en cône de 6 m devant moi. Chaque ennemi touché fait un jet d'Athlétisme : en cas d'échec il subit les dégâts de base en nécrotique, est repoussé de 3 m et tombe au sol ; en cas de réussite il subit la moitié des dégâts. Action.",
        "formal": {
            "name": "Vague de sang",
            "activation": {"mode": "single", "costs": [{"action": T("action", "action"), "amount": C(1)}], "concentration": False, "requirements": []},
            "parameters": [],
            "program": {"kind": "for_each", "id": "n1", "bind": "cible",
                        "selector": {"kind": "area", "relation": "enemy", "entity_kind": "creature",
                                     "area": {"shape": "cone", "origin": {"kind": "self"}, "length_m": C(6)}},
                        "body": {"kind": "check", "id": "n2",
                                 "check": {"kind": "save", "actor": {"kind": "current"}, "skill": T("skill", "athletics")},
                                 "success": {"kind": "effect", "id": "n3", "operation": "damage", "target": {"kind": "current"},
                                             "amount": {"kind": "calc", "operator": "divide", "args": [{"kind": "ref", "ref": "ability.base_damage"}, C(2)]},
                                             "damage_type": {"kind": "term", "term": T("damage", "necrotic")}},
                                 "failure": {"kind": "sequence", "id": "n4", "steps": [
                                     {"kind": "effect", "id": "n5", "operation": "damage", "target": {"kind": "current"},
                                      "amount": {"kind": "ref", "ref": "ability.base_damage"}, "damage_type": {"kind": "term", "term": T("damage", "necrotic")}},
                                     {"kind": "effect", "id": "n6", "operation": "move", "target": {"kind": "current"}, "mode": "push",
                                      "amount": C(3), "distance_kind": "exact", "source_ref": {"kind": "self"}},
                                     {"kind": "effect", "id": "n7", "operation": "apply", "target": {"kind": "current"},
                                      "state": {"namespace": "profile", "term": T("state", "prone")}},
                                 ]}}},
            "unresolved": [],
            "families": ["offense", "control", "mobility"],
        },
    },
    {
        "text": "Quand un ennemi me touche au corps à corps, je fais pousser des ronces : jusqu'à la fin de mon prochain tour, mon armure augmente de 2. Réaction.",
        "formal": {
            "name": "Peau de ronces",
            "activation": {"mode": "single", "costs": [{"action": T("action", "reaction"), "amount": C(1)}], "trigger": "attack_hit",
                           "concentration": False, "requirements": [{"kind": "target", "text": "l'attaque qui touche est une attaque au corps à corps d'un ennemi"}]},
            "parameters": [],
            "program": {"kind": "effect", "id": "n1", "operation": "add", "target": {"kind": "self"}, "property": "defense.armor", "amount": C(2),
                        "duration": {"kind": "until", "end_event": "turn_end", "anchor": "caster_turn"}},
            "unresolved": [],
            "families": ["defense"],
        },
    },
]


def validated_examples() -> list[dict]:
    spec = importlib.util.spec_from_file_location("validate_v03", ONTOLOGY / "validate_v03.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)  # top level only loads the ontology; main() is not run
    for example in EXAMPLES:
        errors = module.validate(complete(example["formal"], "exemple"))
        if errors:
            raise SystemExit(f"Exemple invalide ({example['formal']['name']}) : {errors}")
    return EXAMPLES


def complete(formal: dict, identifier: str) -> dict:
    """Fields set by the server, never by the model (same function as functions/api/forge-ai.js)."""
    return {
        "version": "0.3.0", "id": f"forge:{identifier}", "profile": "cardenveil",
        "source": {"url": "urn:cardenveil:forge", "locator": "texte libre", "origin": "cardenveil"},
        "status": "partial" if formal.get("unresolved") else "hypothetical", **formal,
    }


def style_examples() -> list[dict]:
    characters = {character["id"]: character for character in json.loads(CHARACTERS.read_text(encoding="utf-8"))}
    keep = ("name", "description", "value", "usage", "incantation", "save")
    out = []
    for identifier, index in STYLE_EXAMPLES:
        capacities = characters.get(identifier, {}).get("capacities", [])
        if len(capacities) >= index:
            capacity = capacities[index - 1]
            out.append({key: capacity.get(key) for key in keep} | {"color": (capacity.get("cost") or {}).get("color")})
    return out


def totem_examples() -> list[dict]:
    characters = {character["id"]: character for character in json.loads(CHARACTERS.read_text(encoding="utf-8"))}
    return [{"nom": characters[identifier]["totem"]["nom"], "description": characters[identifier]["totem"]["description"]}
            for identifier in TOTEM_EXAMPLES if characters.get(identifier, {}).get("totem", {}).get("description")]


def labels(rules: dict, mechanics: dict) -> dict:
    pick = lambda items, key="fr": {item["id"]: item.get(key) or item["id"] for item in items}
    return {
        "damage": pick(rules["damage_types"]), "state": pick(rules["conditions"]), "elemental_state": pick(rules["elemental_states"]),
        "attribute": pick(rules["attributes"]), "skill": pick(rules["skills"]), "action": pick(rules["actions"]),
        "operation": pick(mechanics["operations"]), "property": pick(mechanics["properties"]), "event": pick(mechanics["events"]),
        "family": pick(mechanics["families"]),
    }


def main() -> None:
    schema, mechanics, rules, profiles = load("ability.universal.schema.json"), load("mechanics.json"), load("rules.json"), load("profiles.json")
    data = {
        "grammar": generate_grammar(schema, mechanics),
        "vocabulary": vocabulary(rules, profiles, mechanics),
        "examples": validated_examples(),
        "styleExamples": style_examples(),
        "totemExamples": totem_examples(),
        "cardSuits": [{"id": suit["id"], "fr": suit["fr"], "usage": suit.get("usual_function", "")} for suit in rules["card_suits"]],
        "profileTerms": profiles["cardenveil"]["domains"],
        "propertyTypes": {item["id"]: item["value_type"] for item in mechanics["properties"]},
        "schema": schema,
    }
    OUTPUT.write_text(
        "// Généré par scripts/export_forge_ability.py : ne pas modifier à la main.\n"
        f"export default {json.dumps(data, ensure_ascii=False, separators=(',', ':'))};\n",
        encoding="utf-8",
    )
    LABELS.write_text(json.dumps(labels(rules, mechanics), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{OUTPUT.relative_to(ROOT)}: grammaire {len(data['grammar'])} car., vocabulaire {len(data['vocabulary'])} car., "
          f"{len(data['examples'])} exemples validés, {len(data['styleExamples'])} exemples de style, {len(data['totemExamples'])} totems")


if __name__ == "__main__":
    main()
