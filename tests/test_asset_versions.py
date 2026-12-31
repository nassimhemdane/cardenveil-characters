"""Prevent stale browser images after a character archive is updated."""

import importlib
from pathlib import Path

import pytest


def test_image_urls_follow_content(monkeypatch, tmp_path):
    """Unchanged bytes keep their URL; replacement bytes get a new existing file."""
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "web"))
    build = importlib.import_module("build")
    monkeypatch.setattr(build, "PUBLIC", tmp_path)
    first = build._write_versioned_asset("assets/example/portrait.png", b"first")
    assert build._write_versioned_asset("assets/example/portrait.png", b"first") == first
    second = build._write_versioned_asset("assets/example/portrait.png", b"replacement")
    assert first != second
    assert (tmp_path / first.lstrip("/")).read_bytes() == b"first"
    assert (tmp_path / second.lstrip("/")).read_bytes() == b"replacement"


def test_thumbnail_is_small_and_optional(monkeypatch, tmp_path):
    """The phone catalogue gets a light square; a missing or broken portrait gives none."""
    image = pytest.importorskip("PIL.Image")
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "web"))
    build = importlib.import_module("build")
    monkeypatch.setattr(build, "PUBLIC", tmp_path)
    folder = tmp_path / "assets" / "example"
    folder.mkdir(parents=True)
    image.new("RGB", (600, 900), "red").save(folder / "portrait.png")
    (folder / "broken.png").write_bytes(b"not an image")
    url = build._write_thumbnail("example", "/assets/example/portrait.png")
    assert url.startswith("/assets/example/thumb.") and url.endswith(".webp")
    with image.open(tmp_path / url.lstrip("/")) as thumbnail:
        assert thumbnail.size == (build.THUMBNAIL_SIZE, build.THUMBNAIL_SIZE)
    assert build._write_thumbnail("example", "") == ""
    assert build._write_thumbnail("example", "/assets/example/broken.png") == ""
