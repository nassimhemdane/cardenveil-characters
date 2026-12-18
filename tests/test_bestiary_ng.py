"""Validate the NG collection separately from the legacy SRD set."""
import json
from pathlib import Path


def test_ng_import_preserves_combat_data_and_resolves_portraits(monkeypatch):
    web = Path(__file__).resolve().parents[1] / "web"
    monkeypatch.syspath_prepend(str(web))
    from bestiaire_pages import load_ng

    source = json.loads((web / "bestiaire/ng/creatures.json").read_text("utf8"))
    entries = load_ng()
    assert len(entries) == len(source) == 289
    assert len({npc["id"] for npc, _, _ in entries}) == len(entries)
    assert len({npc["identity"]["nom"] for npc, _, _ in entries}) == len(entries)
    assert sum("Composant" in e["nomSource"] for _, e, _ in entries) == 19
    for original, (npc, entry, native) in zip(source, entries, strict=True):
        assert entry["id"] == native["id"] == npc["id"]
        assert native["id"] == (
            "squelette-ng" if original["id"] == "squelette" else original["id"]
        )
        for field in original.keys() - {"portrait", "identity", "id"}:
            assert original[field] == native[field]
        assert entry["portrait"] == native["portrait"]
        assert (web / "public" / entry["portrait"].lstrip("/")).is_file()
        assert len(entry["capacites"]) == len(original["capacities"])
        for capacity in entry["capacites"]:
            assert (web / "public" / capacity["icon"].lstrip("/")).is_file()
