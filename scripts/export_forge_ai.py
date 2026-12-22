"""Generate the data of the Forge's Gemini assistant (functions/api/forge-ai.js).

- catalogue metadata: the same anti-invention prompt and class vocabulary as
  ``scripts/fill_catalog_metadata.py`` (src/cardenveil/importers/pdf/prompts/extract_catalog_metadata.md);
- pictogram stage 1: the annotation brief and the V0.4 ontology vocabulary (contract cardenveil-picto/1.0,
  D:\\Cardenveil\\picto_pipeline\\CONTRACT.md). Gemini only annotates; it never sees any icon.

    py -3.11 scripts/export_forge_ai.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ONTOLOGY = ROOT / "Ontologies" / "cardenveil_ontology_v0.4" / "themes_visual.json"
CATALOG_PROMPT = ROOT / "src" / "cardenveil" / "importers" / "pdf" / "prompts" / "extract_catalog_metadata.md"
METADATA = ROOT / "web" / "catalog-metadata.json"
OUTPUT = ROOT / "functions" / "_lib" / "forge-ai-data.js"

FAMILIES = {
    "offense": "Offense : dommage ou hausse des dommages sortants.",
    "defense": "Défense : prévention, réduction ou interception des effets nuisibles.",
    "recovery": "Récupération : restauration, stabilisation, réparation.",
    "control": "Contrôle : restriction de l'autonomie ou des options.",
    "mobility": "Mobilité : position, vitesse et modes de déplacement volontaires ou forcés.",
    "alteration": "Altération : modification de caractéristiques, états ou propriétés.",
    "creation": "Création et invocation : existence, duplication, suppression ou invocation d'entités.",
    "environment": "Environnement : modification du terrain, des objets et des zones.",
    "information": "Information et perception : accès, transmission, dissimulation, falsification d'information.",
    "social": "Interaction sociale : relations, émotions, communication et négociation.",
    "resources": "Gestion des ressources : allocation, échange, consommation et conversion de ressources.",
    "metarules": "Manipulation des règles : modification de résolution, permissions, événements ou économie d'actions.",
}
DAMAGE_TYPES = {
    "bludgeoning": "contondant", "slashing": "tranchant", "piercing": "perçant", "psychic": "psychique",
    "necrotic": "nécrotique", "radiant": "radiant", "force": "force", "arcane": "arcanique", "fire": "feu",
    "ice": "glace", "water": "eau", "lightning": "foudre", "toxic": "toxique",
}

BRIEF = """Tu es l'agent d'ÉTAPE 1 d'un pipeline : tu traduis des capacités du JDR Cardenveil dans l'ontologie
visuelle V0.4. Tu ne choisis AUCUN pictogramme et tu n'en nommes aucun : un autre modèle, indépendant,
choisira l'icône à partir de ta seule annotation.

Pour chaque capacité fournie :
- `themes` : 3 à 7 concepts du catalogue ci-dessous, avec leur `role` :
  - `primary` : 1 ou 2 concepts qui disent ce qu'est la capacité visuellement (ce qu'on verrait) ;
  - `secondary` : ce qui la précise (substance, objet, état infligé, geste) ;
  - `contextual` : ambiance ou origine.
  Les concepts `marker.*` (badges) jamais en `primary` : seulement en secondary ou contextual, s'il y a un
  effet de règle, un ciblage ou une temporalité notable. `confidence` : `explicit` si le texte le dit,
  `inferred` sinon. Choisis le concept le plus spécifique qui existe ; n'invente aucun identifiant.
- `families` : 1 à 3 familles mécaniques, la principale d'abord.
- `damage_type` : seulement si le texte ou la valeur le donne, sinon null.
Pense à ce qui DISTINGUE chaque capacité des autres capacités du même personnage : le concept primaire
doit porter cette différence. Recopie `ability_id` tel quel. Aucun texte libre, ni nom, ni description."""


def concept_catalogue(document: dict) -> tuple[str, list[str], list[str]]:
    facets = {facet["id"]: facet for facet in document["facets"]}
    lines, ids, markers = [], [], []
    current = None
    for concept in document["concepts"]:
        if concept["facet"] == "style":
            continue
        if concept["facet"] != current:
            current = concept["facet"]
            facet = facets.get(current, {})
            lines.append(f"\n## {current} — {facet.get('label', {}).get('fr', current)} : {facet.get('scope_fr', '')}".rstrip(" :"))
        aliases = f" ({', '.join(concept['aliases'])})" if concept.get("aliases") else ""
        group = " [groupe]" if concept["kind"] == "group" else ""
        lines.append(f"- `{concept['id']}` — {concept['label']['fr']}{aliases}{group}")
        ids.append(concept["id"])
        if concept["id"].startswith("marker."):
            markers.append(concept["id"])
    return "\n".join(lines).strip(), ids, markers


def main() -> None:
    ontology = json.loads(ONTOLOGY.read_text(encoding="utf-8"))
    catalogue, ids, markers = concept_catalogue(ontology)
    families = "\n".join(f"- `{key}` — {text}" for key, text in FAMILIES.items())
    damage = ", ".join(f"`{key}` ({label})" for key, label in DAMAGE_TYPES.items())
    annotate_prompt = f"{BRIEF}\n\n# Catalogue des concepts V0.4\n{catalogue}\n\n# Familles mécaniques\n{families}\n\n# Types de dégâts\n{damage}"
    data = {
        "catalogPrompt": CATALOG_PROMPT.read_text(encoding="utf-8").strip(),
        "classVocabulary": json.loads(METADATA.read_text(encoding="utf-8"))["classVocabulary"],
        "annotatePrompt": annotate_prompt,
        "ontologyVersion": "0.4.0",
        "concepts": ids,
        "markers": markers,
        "families": list(FAMILIES),
        "damageTypes": list(DAMAGE_TYPES),
    }
    OUTPUT.write_text(
        "// Généré par scripts/export_forge_ai.py : ne pas modifier à la main.\n"
        f"export default {json.dumps(data, ensure_ascii=False, indent=1)};\n",
        encoding="utf-8",
    )
    print(f"{OUTPUT.relative_to(ROOT)}: {len(ids)} concepts, prompt {len(annotate_prompt)} caractères")


if __name__ == "__main__":
    main()
