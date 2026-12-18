"""Export the rpsheet contract used by the Forge (web/atelier-app/src/forge).

The Forge edits the very same ``*.rpsheet.json`` files as the published character pages. To avoid
a second, drifting definition, its blank sheet and its structural schema are generated from the
``cardenveil.domain.sheet`` dataclasses. ``tests/test_forge_schema.py`` fails when the generated
file is stale.

    py -3.11 scripts/export_forge_schema.py
"""

from __future__ import annotations

import json
import sys
import types
from dataclasses import MISSING, fields, is_dataclass
from pathlib import Path
from typing import get_args, get_origin, get_type_hints

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from cardenveil.domain.sheet import Character  # noqa: E402
from cardenveil.serialization import character_to_dict  # noqa: E402
from cardenveil.serialization.rpsheet import _to_json_value  # noqa: E402

OUTPUT = ROOT / "web" / "atelier-app" / "src" / "forge" / "model" / "rpsheet.contract.json"
SCALARS = {str: "str", int: "int", float: "float", bool: "bool", type(None): "null"}


def describe(annotation: object) -> dict[str, object]:
    origin = get_origin(annotation)
    if origin is list:
        return {"kind": "list", "items": describe(get_args(annotation)[0])}
    if origin is types.UnionType:
        return {"kind": "union", "of": [describe(choice) for choice in get_args(annotation)]}
    if annotation is object:
        return {"kind": "any"}
    if isinstance(annotation, type) and is_dataclass(annotation):
        hints = get_type_hints(annotation)
        described: dict[str, object] = {}
        for item in fields(annotation):
            name = item.metadata.get("json_name", item.name)
            required = item.default is MISSING and item.default_factory is MISSING
            described[name] = {"type": describe(hints[item.name]), "required": required}
        return {"kind": "object", "fields": described}
    if annotation in SCALARS:
        return {"kind": "scalar", "type": SCALARS[annotation]}
    if annotation == str | int | float | bool | None:  # pragma: no cover - alias safety
        return {"kind": "any"}
    raise TypeError(f"Unsupported annotation: {annotation!r}")


def blank_items() -> dict[str, object]:
    """Default element of every list of objects (capacities, weapons…), as the core writes it."""
    hints = get_type_hints(Character)
    items: dict[str, object] = {}
    for item in fields(Character):
        annotation = hints[item.name]
        if get_origin(annotation) is list:
            element = get_args(annotation)[0]
            if isinstance(element, type) and is_dataclass(element):
                items[item.metadata.get("json_name", item.name)] = _to_json_value(element())
    return items


def contract() -> dict[str, object]:
    return {
        "source": "cardenveil.domain.sheet.Character — généré par scripts/export_forge_schema.py",
        "blank": character_to_dict(Character(id="")),
        "items": blank_items(),
        "schema": describe(Character),
    }


def render() -> str:
    return json.dumps(contract(), ensure_ascii=False, indent=1) + "\n"


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(render(), encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
