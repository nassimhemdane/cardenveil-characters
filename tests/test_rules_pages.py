"""Regression coverage for the source-based, script-independent rules library."""

import importlib
import json
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_emphasis_preserves_rule_text_and_markdown_safety():
    """Reading emphasis must preserve wording and keep markup safely escaped."""
    module = importlib.import_module("web.rules_pages")
    text = "L’armure absorbe au maximum 50 % : <script>alert(1)</script>."
    rendered = module.emphasize(text)
    assert "<strong>50 %</strong>" in rendered
    assert "<script>" not in rendered
    assert unescape(rendered.replace("<strong>", "").replace("</strong>", "")) == text
    rendered = module.inline("**50 %** et `1d8`, [parade](/regles/combat/)")
    assert rendered == (
        '<strong>50 %</strong> et <code>1d8</code>, '
        '<a href="/regles/combat/">parade</a>'
    )


class Links(HTMLParser):
    """Collect local links and anchors without a browser or third-party parser."""

    def __init__(self):
        """Initialize per-document link and ID collections."""
        super().__init__()
        self.links = []
        self.ids = []

    def handle_starttag(self, tag, attrs):
        """Record targets for duplicate-anchor and broken-link checks."""
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])


def test_rules_build_and_links(tmp_path, monkeypatch):
    """Every current chapter, race image, legacy redirect and search anchor resolves."""
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    module = importlib.import_module("rules_pages")
    module.build_rules(ROOT, tmp_path)
    assert len(module.CHAPTERS) == 12
    assert module.CHAPTERS[0][1] == "reference-rapide"
    assert {chapter[0] for chapter in module.CHAPTERS} == {"Règles générales", "Campagne — optionnel", "Règles pour MJ"}
    progression = next(chapter for chapter in module.CHAPTERS if chapter[1] == "progression")
    assert progression[2] == "Progression de campagne"
    assert progression[4] == "campagne/progression.md"
    active = {chapter[1] for chapter in module.CHAPTERS}
    assert active == {"reference-rapide", "systeme-de-base", "creation", "races",
                      "progression", "combat", "capacites", "narration", "glossaire", "fiche-mj",
                      "interference", "sauvegardes"}
    pages = list((tmp_path / "regles").rglob("index.html"))
    assert len(pages) == 21  # Twelve chapters, home, eight compatibility redirects.
    for path in pages:
        source = path.read_text("utf-8")
        parser = Links()
        parser.feed(source)
        assert len(parser.ids) == len(set(parser.ids)), path
        if 'http-equiv="refresh"' not in source:
            assert 'aria-label="Chapitres"' in source
            assert "Arbitrages du MJ" not in source
        for link in parser.links:
            if link.startswith("#"):
                assert link[1:] in parser.ids, (path, link)
            elif link.startswith("/regles/"):
                route, _, anchor = link.partition("#")
                target = tmp_path / route.strip("/") / "index.html"
                assert target.is_file(), link
                if anchor:
                    assert f'id="{anchor}"' in target.read_text("utf-8"), link
    index = json.loads((tmp_path / "regles/search.json").read_text("utf-8"))
    assert len(index) > 100
    assert {entry["url"].split("/")[2] for entry in index} == active
    for entry in index:
        url, _, anchor = entry["url"].partition("#")
        page = (tmp_path / url.strip("/") / "index.html").read_text("utf-8")
        if anchor:
            assert f'id="{anchor}"' in page
        assert entry["text"] and entry["format"] == "markdown"
        assert entry["source"].endswith(".md") and entry["source"] != "Partie MJ.md"
        assert "![[" not in entry["text"] and "page undefined" not in entry["text"]
    races = (tmp_path / "regles/races/index.html").read_text("utf-8")
    assert races.count('class="race-card"') == 26
    assert races.count('class="rule-illustration"') == 25
    assert "Illustration non disponible" in races
    import re
    for url in re.findall(r'src="(/assets/rules/[^"]+)"', races):
        assert (tmp_path / url.lstrip("/")).is_file()
    base = (tmp_path / "regles/systeme-de-base/index.html").read_text("utf-8")
    assert 'class="rule-heading"' in base
    assert 'class="source-cite"' not in base and 'id="source-document"' not in base
    for path in pages:
        page = path.read_text("utf-8")
        assert 'id="reading-size"' not in page and 'id="reading-theme"' not in page
        assert 'class="document-source"' not in page and 'Consulter le Markdown source' not in page
    combat = (tmp_path / "regles/combat/index.html").read_text("utf-8")
    assert 'class="chapter-navigation" data-chapter="combat" open' in combat
    assert 'class="chapter-sections"' in combat and 'class="chapter-subsections"' in combat
    assert 'href="/regles/combat/#actions-disponibles-en-combat">Actions en combat</a>' in combat
    assert 'href="/regles/combat/#actions-principales"' in combat
    assert 'href="/regles/combat/#actions-bonus"' in combat
    assert 'href="/regles/combat/#reactions"' in combat
    assert 'href="/regles/combat/#engagement"' in combat
    assert 'href="/regles/combat/#critiques-avec-avantage"' in combat
    assert 'Gantelet de combat' in combat and 'Twinblade' not in combat
    assert 'À chaque critique, relancer avec' in unescape(combat)
    capacities = (tmp_path / "regles/capacites/index.html").read_text("utf-8")
    creation = (tmp_path / "regles/creation/index.html").read_text("utf-8")
    races = (tmp_path / "regles/races/index.html").read_text("utf-8")
    search_text = " ".join(entry["text"] for entry in index)
    assert "(Esprit ÷ 2, arrondi à l’inférieur) + 1" in capacities
    assert "Nature-Survie" in creation and "Nature-Survie" in search_text
    assert "avantage à tous vos jets d’initiative" in races
    assert "Esprit/2 capacités maximum" not in capacities
    assert "Avantage aux 2 premiers jets d’initiative" not in races
    assert "10 archétypes de Totems" in capacities
    assert "Les 7 piliers d'un Totem" in unescape(capacities)
    assert 'trois jets au total' in capacities
    narrative = (tmp_path / "regles/narration/index.html").read_text("utf-8")
    assert 'Goals et jeu RP' in narrative and '<strong>Bonds</strong>' in narrative
    assert 'Cartes données au MJ' not in narrative
    for path in pages:
        page = path.read_text("utf-8")
        assert 'class="docs-toc"' not in page and 'Sur cette page' not in page
        assert 'class="mobile-toc"' not in page
        if 'http-equiv="refresh"' not in page:
            assert '/rules.css?v=' in page
            assert page.count('class="chapter-heading"') == len(module.CHAPTERS)
            assert page.count('class="chapter-navigation"') == len(module.CHAPTERS)
            for chapter in module.CHAPTERS:
                assert f'data-chapter="{chapter[1]}"' in page
    home = (tmp_path / "regles/index.html").read_text("utf-8")
    assert home.index('class="quick-reference-feature"') < home.index('class="docs-search"')
    assert 'class="quick-reference-home"' in home
    legacy = (tmp_path / "regles/arbitrages/index.html").read_text("utf-8")
    assert 'http-equiv="refresh"' in legacy and "Arbitrages du MJ" not in legacy


def test_source_text_is_not_rewritten(tmp_path, monkeypatch):
    """Canonical Markdown stays in the repo, while the old MJ file is never published."""
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    module = importlib.import_module("rules_pages")
    module.build_rules(ROOT, tmp_path)
    snapshot = ROOT / "docs/rules/fragmented"
    manifest = json.loads((snapshot / "manifest.json").read_text("utf-8"))
    players = [d for d in manifest["documents"].values() if d.get("audience") != "mj"]
    assert len(players) == 8
    assert set(manifest["documents"]) - {"fiche-mj", "interference", "sauvegardes"} == {
        key for key, d in manifest["documents"].items() if d.get("audience") != "mj"}
    assert not (snapshot / "Partie MJ.md").exists()
    for key, source in manifest["documents"].items():
        raw = (snapshot / source["file"]).read_bytes()
        assert raw
        page = (tmp_path / "regles" / key / "index.html").read_text("utf-8")
        assert 'class="original-page"' not in page
        assert 'class="document-source"' not in page
        assert 'class="source-cite"' not in page
    assert not (tmp_path / "regles/pdf-import").exists()
    html, _ = module.markdown("# Title\n\n## Heading\n\n<script>alert(1)</script>\n")
    assert "<script>" not in html and "&lt;script&gt;" in html


def test_current_markdown_renderer_nested_lists_and_safety(monkeypatch):
    """Support actual Obsidian constructs without executing HTML or external image URLs."""
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    renderer = importlib.import_module("fragmented_rules").Markdown({}, {})
    source = ("# Title\n\n## Heading\n\n- Parent\n    - Child **important**\n\n"
              "> Une citation.\n\n1. Premier\n2. Second\n\n"
              "| A | B |\n| --- | --- |\n| 0 | 5 |\n\n"
              "<script>alert(1)</script>\n\n[unsafe](javascript:alert(1))\n\n"
              "![[missing.png|400]]\n\n### Heading\n")
    html = renderer.render(source)
    assert "<strong>important</strong>" in html
    assert html.count("<ul>") == 2 and "<ol" in html
    assert "<blockquote" in html and "<thead>" in html and "<tbody>" in html
    assert "<script>" not in html and 'href="javascript:' not in html
    assert "Illustration non disponible" in html
    assert len({anchor for anchor, _ in renderer.toc}) == len(renderer.toc)


def test_gm_sheet_is_complete_and_identical_in_both_editions(tmp_path, monkeypatch):
    """The GM sheet keeps every source word, its collapsible memo and its French text in English pages."""
    import re
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    rules = importlib.import_module("fragmented_rules")
    localization = importlib.import_module("localization")
    words = lambda text: re.findall(r"\w+", text)
    source = (ROOT / "docs/rules/fragmented/mj/fiche-combat.md").read_text("utf-8")
    plain = re.sub(r"</?(?:details|summary|strong)>", "", source)
    plain = re.sub(r"\]\([^)]+\)", "]", plain).split("\n", 1)[1]
    ui = json.loads((ROOT / "web/i18n/ui.en.json").read_text("utf-8"))
    for locale in ("fr", "en"):
        rules.build(ROOT, tmp_path / locale, locale=locale)
        page = (tmp_path / locale / "regles/fiche-mj/index.html").read_text("utf-8")
        if locale == "en":
            parser = localization.LocalizedHTML(ui)
            parser.feed(page)
            page = "".join(parser.parts)
            assert 'href="https://cardenveil-characters.pages.dev/en/regles/combat/' in page
            assert "GM rules" in page
        body = page.split('<div class="rule-document"', 1)[1].split(">", 1)[1].split('<nav class="chapter-links"')[0]
        assert words(rules.Text(body).value) == words(plain)
        assert body.count('<details class="rule-details">') == body.count("</details>") == 1
        assert "&lt;" not in body and "**" not in body
        for anchor in ("interactions-elementaires", "combinaisons-elementaires"):
            assert f'id="{anchor}"' in (tmp_path / locale / "regles/combat/index.html").read_text("utf-8")


def test_glossary_index_is_sorted_and_keeps_floor_rounding(tmp_path, monkeypatch):
    """Glossary terms stay alphabetical, and both editions publish the French page."""
    import re
    import unicodedata
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    rules = importlib.import_module("fragmented_rules")
    source = (ROOT / "docs/rules/fragmented/glossaire.md").read_text("utf-8")
    index = source.split("## Index alphabétique", 1)[1].split("\n## ", 1)[0]
    terms = re.findall(r"^\| \[([^\]]+)\]", index, re.M)
    fold = lambda text: unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().casefold()
    assert len(terms) > 35 and terms == sorted(terms, key=fold)
    assert "arrondi à l’inférieur" in source and "supérieur" not in source
    for locale in ("fr", "en"):
        rules.build(ROOT, tmp_path / locale, locale=locale)
        page = (tmp_path / locale / "regles/glossaire/index.html").read_text("utf-8")
        assert '<div class="rule-document" lang="fr" data-keep-language>' in page
        for anchor in ("planque", "analyse", "invisibilite", "friendly-fire", "chute"):
            assert f'id="{anchor}"' in page


def test_interference_page_embeds_its_figures(tmp_path, monkeypatch):
    """The GM decision chapter opens with the flowchart and keeps figures out of search."""
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    module = importlib.import_module("rules_pages")
    module.build_rules(ROOT, tmp_path)
    page = (tmp_path / "regles/interference/index.html").read_text("utf-8")
    assert page.count('<figure class="rule-figure') == 4 and "![[" not in page
    assert page.index("rule-flow") < page.index('id="quand-y-a-t-il-interference"')
    index = json.loads((tmp_path / "regles/search.json").read_text("utf-8"))
    entries = [entry for entry in index if entry["url"].startswith("/regles/interference/")]
    assert entries and not any("Destination A" in entry["text"] for entry in entries)
