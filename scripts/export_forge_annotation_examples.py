"""Exemples annotés donnés à Gemini pour l'étape 1 des pictogrammes (functions/api/forge-ai.js).

Lit les annotations de référence du pipeline (contrat cardenveil-picto/1.0) et écrit, pour chaque capacité ou
Totem déjà annoté, son texte et ses concepts. La Forge y cherche les capacités les plus proches de celles à
annoter (functions/_lib/annotation-examples.js). À relancer quand des annotations changent.

    py -3.11 scripts/export_forge_annotation_examples.py [D:\\Cardenveil\\picto_pipeline]
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "functions" / "_lib" / "forge-annotation-data.js"
ONTOLOGY = ROOT / "Ontologies" / "cardenveil_ontology_v0.4" / "themes_visual.json"
MAX_DESCRIPTION = 420


def short(value: object, limit: int) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0] + "…"


def apply_overlay(answers: dict[str, dict], overlay: dict) -> None:
    """Reporte les concepts ajoutés après l'annotation (overlay_v041.json) sans toucher aux annotations d'origine."""
    for change, ids in overlay.get("replace", {}).items():
        old, new = change.split(">")
        for ability in ids:
            next(theme for theme in answers[ability]["themes"] if theme["concept"] == old)["concept"] = new
    for concept, ids in overlay.get("demote", {}).items():
        for ability in ids:
            next(theme for theme in answers[ability]["themes"] if theme["concept"] == concept)["role"] = "secondary"
    for change, ids in overlay.get("add", {}).items():
        concept, role = change.split(":")
        for ability in ids:
            themes = answers[ability]["themes"]
            position = sum(theme["role"] == "primary" for theme in themes)
            themes.insert(position, {"concept": concept, "role": role, "confidence": "explicit"})
            if sum(theme["role"] == "primary" for theme in themes) > 2:
                raise SystemExit(f"{ability} : plus de deux concepts principaux")


def main() -> None:
    pipeline = Path(sys.argv[1] if len(sys.argv) > 1 else r"D:\Cardenveil\picto_pipeline")
    inputs = {}
    for folder in ("inputs", "inputs_all"):
        for path in sorted((pipeline / folder).glob("*.json")):
            for item in json.loads(path.read_text(encoding="utf-8"))["items"]:
                inputs[item["ability_id"]] = item
    answers = {}
    for path in sorted((pipeline / "annotations_final").glob("*.json")):
        for answer in json.loads(path.read_text(encoding="utf-8"))["items"]:
            answers[answer["ability_id"]] = answer
    overlay = pipeline / "overlay_v041.json"
    if overlay.exists():
        apply_overlay(answers, json.loads(overlay.read_text(encoding="utf-8")))
    concepts = {concept["id"] for concept in json.loads(ONTOLOGY.read_text(encoding="utf-8"))["concepts"]
                if concept["scope"] != "optional_nonfantasy"}
    examples = []
    for ability, answer in answers.items():
        source = inputs[ability]
        examples.append({
            "id": ability,
            "name": short(source.get("name"), 80),
            "description": short(source.get("description"), MAX_DESCRIPTION),
            "families": answer["families"],
            "damage_type": answer["damage_type"],
            # Les concepts modernes ne sont plus proposés : ils ne sont pas montrés en exemple non plus.
            "themes": [[theme["concept"], theme["role"], theme["confidence"]]
                       for theme in answer["themes"] if theme["concept"] in concepts],
        })
    lines = ",\n".join(json.dumps(example, ensure_ascii=False, separators=(",", ":")) for example in examples)
    OUTPUT.write_text(
        "// Généré par scripts/export_forge_annotation_examples.py : ne pas modifier à la main.\n"
        f"export default [\n{lines}\n];\n", encoding="utf-8")
    print(f"{OUTPUT.relative_to(ROOT)}: {len(examples)} exemples, {OUTPUT.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
