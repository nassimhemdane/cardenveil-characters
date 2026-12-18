"""The Forge edits rpsheet files: its generated contract must follow the core dataclasses."""

import importlib.util
import json
from pathlib import Path

from cardenveil.serialization import character_from_dict

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "web" / "atelier-app" / "tests" / "fixtures" / "forge"
spec = importlib.util.spec_from_file_location(
    "export_forge_schema", ROOT / "scripts" / "export_forge_schema.py"
)
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


def test_contract_is_up_to_date():
    current = exporter.OUTPUT.read_text(encoding="utf-8")
    assert current == exporter.render(), "Relancer: py -3.11 scripts/export_forge_schema.py"


def test_blank_sheet_is_loadable_by_core():
    blank = json.loads(exporter.OUTPUT.read_text(encoding="utf-8"))["blank"]
    character_from_dict(blank)


def test_forge_fixtures_are_loadable_by_core():
    """Sheets exported by the Forge's own tests must remain valid rpsheet documents."""
    fixtures = sorted(FIXTURES.glob("*.rpsheet.json"))
    assert fixtures
    for path in fixtures:
        character_from_dict(json.loads(path.read_text(encoding="utf-8")))


reference_spec = importlib.util.spec_from_file_location(
    "export_forge_reference", ROOT / "scripts" / "export_forge_reference.py"
)
reference_exporter = importlib.util.module_from_spec(reference_spec)
reference_spec.loader.exec_module(reference_exporter)


def test_rules_reference_is_up_to_date():
    current = reference_exporter.OUTPUT.read_text(encoding="utf-8")
    message = "Relancer: py -3.11 scripts/export_forge_reference.py"
    assert current == reference_exporter.render(), message


def test_rules_reference_matches_sheet_skills():
    reference = json.loads(reference_exporter.OUTPUT.read_text(encoding="utf-8"))
    blank = json.loads(exporter.OUTPUT.read_text(encoding="utf-8"))["blank"]
    assert [skill["id"] for skill in reference["skills"]] == list(blank["skills"])
    assert {aspect["id"] for aspect in reference["aspects"]} <= set(blank["narrative"])
    assert len(reference["races"]) == 26


bank_spec = importlib.util.spec_from_file_location(
    "export_forge_creature_bank", ROOT / "scripts" / "export_forge_creature_bank.py"
)
bank_exporter = importlib.util.module_from_spec(bank_spec)
bank_spec.loader.exec_module(bank_exporter)


def test_creature_bank_is_up_to_date(tmp_path, monkeypatch):
    """The creature bank follows the published bestiary (web/public/data/bestiaire)."""
    current = bank_exporter.OUTPUT.read_text(encoding="utf-8")
    monkeypatch.setattr(bank_exporter, "OUTPUT", tmp_path / "bank.json")
    bank_exporter.main()
    assert (tmp_path / "bank.json").read_text(encoding="utf-8") == current, (
        "Relancer: py -3.11 scripts/export_forge_creature_bank.py"
    )
