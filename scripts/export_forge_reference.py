# ruff: noqa: E501
"""Export the rules reference used by the Forge, read from the public rules.

Source: ``docs/rules/fragmented/creation.md``, the same file that publishes /regles/. The output
(races and their traits, skills, aspects, stat penalties) is display text: the Forge never infers a
mechanical effect from it. ``tests/test_forge_schema.py`` fails when the generated file is stale.

    py -3.11 scripts/export_forge_reference.py
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "rules" / "fragmented" / "creation.md"
MANIFEST = ROOT / "docs" / "rules" / "fragmented" / "manifest.json"
OUTPUT = ROOT / "web" / "atelier-app" / "src" / "forge" / "reference" / "rules.generated.json"

STATS = {"Force": "force", "Agilité": "agilite", "Esprit": "esprit", "Social": "social"}
# Skill names in the rules → rpsheet keys (the rules call « survie » Nature-Survie).
SKILL_KEYS = {
    "Athlétisme": "athletisme", "Résilience": "resilience", "Acrobaties": "acrobaties",
    "Discrétion": "discretion", "Escamotage": "escamotage", "Arcanes": "arcanes",
    "Investigation": "investigation", "Perception": "perception", "Culture": "culture",
    "Nature-Survie": "survie", "Persuasion": "persuasion", "Tromperie": "tromperie",
    "Intimidation": "intimidation", "Représentation": "representation",
    "Perspicacité": "perspicacite", "Dressage": "dressage",
}
# Aspects of the rules table → rpsheet narrative keys.
ASPECT_KEYS = {
    "Cicatrice de vie": "cicatrices", "Pulsion": "pulsion", "Manies & Tics": "maniesEtTics",
    "Instinct": "instinct", "Croyances": "croyances", "Éducation": "education",
    "Personnalité": "personnalite", "Réputation": "reputation",
}


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def plain(text: str) -> str:
    """Markdown inline → plain text (bold, wiki links, typographic spaces)."""
    text = re.sub(r"\[\[[^|\]]*\|([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\[\[([^\]]*)\]\]", r"\1", text)
    text = text.replace("**", "").replace(" ", " ")
    return re.sub(r"\s+", " ", text).strip()


def section(text: str, start: str, end: str) -> str:
    begin = text.index(start)
    return text[begin:text.index(end, begin)]


def headed_blocks(text: str, level: str) -> list[tuple[str, str]]:
    parts = re.split(rf"^{level} (.+)$", text, flags=re.M)
    return [(parts[i].strip(), parts[i + 1]) for i in range(1, len(parts), 2)]


def bullets(block: str) -> list[str]:
    """Top-level bullets, their indented continuation lines folded in."""
    items: list[list[str]] = []
    for line in block.splitlines():
        if not line.strip() or line.lstrip().startswith("!["):
            continue
        if line.startswith("- "):
            items.append([line[2:]])
        elif line.startswith((" ", "\t")) and items:
            items[-1].append(line.strip().removeprefix("- "))
    return [plain(" ".join(item)) for item in items]


def numbered(block: str) -> list[dict[str, object]]:
    """« 1. **Nom** … » items with their indented details."""
    items: list[dict[str, object]] = []
    for line in block.splitlines():
        match = re.match(r"^\d+\.\s+(.*)$", line)
        if match:
            items.append({"title": plain(match.group(1)).rstrip(" :"), "details": []})
        elif line.strip() and line.startswith((" ", "\t")) and items:
            items[-1]["details"].append(plain(line.strip().removeprefix("- ")))
    return items


def image_url(block: str, images: dict[str, dict[str, object]]) -> str | None:
    """Served URL of the first illustration referenced in a block, through the rules manifest."""
    match = re.search(r"!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]|!\[[^\]]*\]\(([^)]+)\)", block)
    if not match:
        return None
    reference = unquote(match.group(1) or match.group(2))
    base = reference.rsplit("/", 1)[-1].strip()
    entry = images.get(base) or next(
        (item for item in images.values() if str(item.get("source", "")).rsplit("/", 1)[-1] == base),
        None,
    )
    return str(entry["url"]) if entry else None


def races(text: str, images: dict[str, dict[str, object]]) -> list[dict[str, object]]:
    result = []
    for heading, body in headed_blocks(section(text, "## Races Jouables", "## Malus des"), "###"):
        label = re.sub(r"^\d+\.\s*", "", heading)
        name = re.sub(r"\s*\(.*\)$", "", label)
        traits = []
        for item in bullets(body):
            match = re.match(r"^([^:]{2,40}?)\s*:\s+(.*)$", item)
            title, body_text = (match.group(1), match.group(2)) if match else ("", item)
            traits.append({"title": title, "text": body_text})
        result.append({
            "id": slug(name), "label": name, "heading": label, "traits": traits,
            "image": image_url(body, images),
        })
    return result


def skills(text: str) -> list[dict[str, str]]:
    result = []
    for stat, body in headed_blocks(section(text, "## COMPÉTENCES", "### Faire un jet"), "###"):
        for item in numbered(body):
            name, _, description = str(item["title"]).partition(" : ")
            combat = next((d for d in item["details"] if d.startswith("➝")), "")
            result.append({
                "id": SKILL_KEYS[name.strip()], "label": name.strip(), "stat": STATS[stat],
                "description": description.strip(),
                "combat": combat.removeprefix("➝").strip().removeprefix("Combat :").strip(),
            })
    return result


def aspects(text: str) -> list[dict[str, str]]:
    table = section(text, "### Aspects liés aux caractéristiques", "Les aspects doivent")
    result, stat = [], ""
    for row in re.findall(r"^\|(.+)\|\s*$", table, flags=re.M):
        cells = [plain(cell) for cell in row.split("|")]
        if len(cells) < 4 or cells[1] in ("Aspect", "---") or set(cells[1]) <= {"-", " "}:
            continue
        stat = STATS.get(cells[0], stat)
        result.append({
            "id": ASPECT_KEYS[cells[1]], "label": cells[1], "stat": stat,
            "description": cells[2], "example": cells[3].strip("«» "),
        })
    return result


def penalties(text: str) -> dict[str, list[dict[str, object]]]:
    body = text[text.index("### Force ≤ 5"):]
    return {
        STATS[re.sub(r"\s*≤.*$", "", heading)]: numbered(block)
        for heading, block in headed_blocks(body, "###")
        if re.sub(r"\s*≤.*$", "", heading) in STATS
    }


def reference() -> dict[str, object]:
    text = SOURCE.read_text(encoding="utf-8")
    images = json.loads(MANIFEST.read_text(encoding="utf-8")).get("images", {})
    return {
        "source": "docs/rules/fragmented/creation.md (scripts/export_forge_reference.py)",
        "races": races(text, images),
        "skills": skills(text),
        "aspects": aspects(text),
        "penalties": penalties(text),
    }


def render() -> str:
    return json.dumps(reference(), ensure_ascii=False, indent=1) + "\n"


def main() -> None:
    OUTPUT.write_text(render(), encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
