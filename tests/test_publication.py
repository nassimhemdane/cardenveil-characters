"""Masquage en ligne des pages non publiées (web/publication.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web"))

import publication  # noqa: E402

MENU = (
    '<nav><a href="/">Personnages</a><a href="/forge/">Forge</a><a href="/combat/">Combat</a>'
    '<a href="/bestiaire/">Bestiaire</a><a href="/aventures/">Aventures</a><a href="/en/gm/">GM Agent</a></nav>'
)


def test_hidden_pages_reads_the_environment() -> None:
    assert publication.hidden_pages({}) == ()
    assert publication.hidden_pages({"CARDENVEIL_HIDDEN_PAGES": " combat, /gm/ ,combat"}) == ("combat", "gm")


def test_strip_links_keeps_published_pages() -> None:
    html = publication.strip_links(MENU, ("combat", "aventures", "gm"))
    assert html == '<nav><a href="/">Personnages</a><a href="/forge/">Forge</a><a href="/bestiaire/">Bestiaire</a></nav>'
    assert publication.strip_links(MENU, ()) == MENU


def test_strip_links_removes_the_guide_widget_with_the_gm_page() -> None:
    page = (
        '<head><link rel="stylesheet" href="/rules-chat.css"><script src="/rules-chat.js" defer></script>'
        '<script src="/gm.js" defer></script></head><section class="rules-chat" aria-label="Guide">'
        '<a href="/gm/">Question</a></section><main>Fiches</main>'
    )
    assert publication.strip_links(page, ("gm",)) == "<head></head><main>Fiches</main>"
    english = '<script src="/en/gm.js" defer></script><script src="/en/rules-chat.js?v=1" defer></script><p>Rules</p>'
    assert publication.strip_links(english, ("gm",)) == "<p>Rules</p>"


def test_finalize_removes_pages_and_redirects_their_urls(tmp_path: Path) -> None:
    for folder in ("combat", "en/gm", "forge"):
        (tmp_path / folder).mkdir(parents=True)
        (tmp_path / folder / "index.html").write_text(MENU, encoding="utf-8")
    (tmp_path / "index.html").write_text(MENU, encoding="utf-8")
    publication.finalize(("combat", "gm"), tmp_path)
    assert not (tmp_path / "combat").exists() and not (tmp_path / "en/gm").exists()
    assert 'href="/combat/"' not in (tmp_path / "forge/index.html").read_text(encoding="utf-8")
    assert 'href="/forge/"' in (tmp_path / "index.html").read_text(encoding="utf-8")
    redirects = (tmp_path / "_redirects").read_text(encoding="utf-8").splitlines()
    assert "/combat/* / 302" in redirects and "/en/gm/* /en/ 302" in redirects
    publication.finalize(("combat", "gm"), tmp_path)
    assert (tmp_path / "_redirects").read_text(encoding="utf-8").splitlines() == redirects


def test_prepare_filters_the_shared_navigation(tmp_path: Path) -> None:
    (tmp_path / "navigation.html").write_text(MENU, encoding="utf-8")
    publication.prepare(("aventures",), tmp_path)
    assert 'href="/aventures/"' not in (tmp_path / "navigation.html").read_text(encoding="utf-8")
