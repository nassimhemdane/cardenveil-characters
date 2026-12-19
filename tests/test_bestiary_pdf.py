"""One-page bestiary regression, including the longest published combat block."""

import re
from pathlib import Path
from zipfile import ZipFile

import pytest

pdf = pytest.importorskip("pymupdf")


def test_bestiary_print_bundle(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "web"))
    from bestiaire_pages import apply_illustrations, load_custom
    from bestiary_pdf import export_collection, pj

    def normalized(text):
        return re.sub("[^a-z0-9]", "", pj._printable_pdf_text(text).lower())

    items = apply_illustrations(load_custom())
    assert {"choufleur", "tiamat"} <= {npc["id"] for npc, _, _ in items}
    new = {entry["id"]: entry for _, entry, _ in items if entry["id"] in {"dya-myasas", "pelican-infecte"}}
    assert len(new) == 2
    for entry in new.values():
        assert entry["verified"]
        assert (Path(__file__).resolve().parents[1] / "web/public" / entry["portrait"].lstrip("/")).is_file()
    export_collection(items, tmp_path)
    with ZipFile(tmp_path / "pdfs/bestiaire.zip") as bundle:
        assert bundle.testzip() is None
        for npc, _, _ in items:
            name = npc["id"] + ".pdf"
            path = tmp_path / "pdfs/bestiaire" / name
            assert path.with_suffix(".svg").read_text("utf8").startswith("<svg")
            raw = path.read_bytes()
            assert bundle.read(name) == raw
            with pdf.open(stream=raw, filetype="pdf") as doc:
                assert len(doc) == 1
                page = doc[0]
                assert page.rect.width == pytest.approx(pj.PAGE_WIDTH, abs=0.1)
                assert page.rect.height == pytest.approx(pj.PAGE_HEIGHT, abs=0.1)
                text = normalized(page.get_text())
                assert normalized(npc["identity"]["nom"]) in text
                assert len(page.get_image_info()) >= len(npc["capacities"])
                if npc["id"] == "choufleur":
                    assert "manoeuvre3" in text
                    assert "assaut1" in text
                    assert all(
                        img["bbox"][2] - img["bbox"][0] >= 26 for img in page.get_image_info()
                    )
                for ability in npc["capacities"]:
                    assert normalized(ability["name"]) in text
                    assert normalized(ability["description"]) in text
