"""Verify that character pages expose real sheet content without executing JavaScript."""

import importlib
import os
import json
import re
import shutil
import subprocess
from html.parser import HTMLParser
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


class VisibleText(HTMLParser):
    """Collect visible text, excluding embedded scripts and their duplicate JSON data."""

    def __init__(self):
        """Prepare a minimal HTML text extractor for assertions."""
        super().__init__()
        self.hidden = False
        self.parts = []

    def handle_starttag(self, tag, attrs):
        """Hide scripts instead of counting their payload as page content."""
        if tag == "script":
            self.hidden = True

    def handle_endtag(self, tag):
        """Resume collecting visible text after a script."""
        if tag == "script":
            self.hidden = False

    def handle_data(self, data):
        """Collect text that a script-free HTML reader can access."""
        if not self.hidden:
            self.parts.append(data)


def visible(source):
    """Normalize text-node whitespace for comparison across nested markup."""
    parser = VisibleText()
    parser.feed(source)
    return " ".join(" ".join(parser.parts).split())


class PreviewMetadata(HTMLParser):
    """Read crawler-visible head tags without executing any page JavaScript."""

    def __init__(self, source):
        """Parse metadata and canonical links from a generated document."""
        super().__init__()
        self.tags = {}
        self.canonical = None
        self.feed(source.split('</head>')[0])

    def handle_starttag(self, tag, attributes):
        """Decode escaped attributes just as a social-preview crawler would."""
        attrs = dict(attributes)
        if tag == 'meta' and ('property' in attrs or 'name' in attrs):
            self.tags[attrs.get('property', attrs.get('name'))] = attrs.get('content')
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonical = attrs['href']


@pytest.fixture
def generator(monkeypatch):
    """Import the standalone build modules in the same environment as their CLI."""
    monkeypatch.syspath_prepend(str(ROOT / "web"))
    return importlib.import_module("static_pages")


def test_all_character_pages_contain_visible_content(generator, monkeypatch, tmp_path):
    """Build all archives in isolation and verify their HTML plus hydration payloads."""
    build = importlib.import_module("build")
    # The bilingual publisher also reads the site's hand-maintained HTML shells.
    for relative in ['index.html', 'print.html', 'gm/index.html',
                     *importlib.import_module('localization').SCRIPTS]:
        target = tmp_path / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / 'web/public' / relative, target)
    for name, directory in {
        "PUBLIC": tmp_path,
        "DATA": tmp_path / "data",
        "ASSETS": tmp_path / "assets",
        "DOWNLOADS": tmp_path / "downloads",
    }.items():
        monkeypatch.setattr(build, name, directory)
    build.build()
    characters = json.loads((tmp_path / "data/characters.json").read_text(encoding="utf-8"))
    index = (tmp_path / "personnages/index.html").read_text(encoding="utf-8")
    assert len(characters) == len(list((ROOT / "Final").glob("*.zip")))
    for c in characters:
        page = (tmp_path / c["pageUrl"].strip("/") / "index.html").read_text("utf-8")
        text = visible(page)
        assert visible(generator.rich(c["identity"]["nom"])) in text
        assert c["pageUrl"] in index
        payload = re.search(
            r'<script id="character-data" type="application/json">(.*?)</script>', page, re.S
        )
        assert payload and json.loads(payload[1]) == c
        for obj in [c["totem"], *c["capacities"]]:
            assert visible(generator.rich(obj["description"])) in text
            if obj.get("image"):
                assert f'src="{obj["image"]}"' in page
        assert c["printUrl"] in page
        preview = PreviewMetadata(page)
        assert preview.canonical == preview.tags['og:url'] == generator.SITE_URL + c['pageUrl']
        assert preview.tags['og:title'] == generator.metadata_text(c['identity']['nom']) + ' — Cardenveil'
        assert preview.tags['og:description'] == preview.tags['description']
        if c.get('portrait'):
            assert preview.tags['og:image'] == preview.tags['twitter:image'] == generator.SITE_URL + c['portrait']
            assert preview.tags['twitter:card'] == 'summary_large_image'
            assert (tmp_path / c['portrait'].lstrip('/')).is_file()


def test_preview_safety_and_missing_data(generator):
    """Escape names/descriptions, suppress markup and avoid bogus missing-image URLs."""
    character = {'id': 'test', 'identity': {'nom': '<p>Élise &amp; "Compagnie"</p>'},
                 'portrait': '/assets/test/portrait.123.png',
                 'catalog': {'gameplaySummary': '<p>Soutien <strong>rapide</strong> &amp; précis.</p><script>evil()</script>'}}
    head, description = generator.character_preview(character)
    preview = PreviewMetadata(generator.document('Test', '', head=head, description=description))
    assert preview.tags['og:title'] == 'Élise & "Compagnie" — Cardenveil'
    assert preview.tags['og:description'] == 'Soutien rapide & précis.'
    assert '<script' not in head and 'evil' not in head and '<p>' not in head
    character['portrait'] = 'https://untrusted.invalid/image.png'
    character['catalog'] = {'loreSummary': '<p>Une histoire.</p>'}
    head, description = generator.character_preview(character)
    preview = PreviewMetadata(head)
    assert 'og:image' not in preview.tags and preview.tags['twitter:card'] == 'summary'
    assert description == 'Une histoire.'
    character['catalog'] = {}
    assert generator.character_preview(character)[1] == 'Découvrez la fiche de Élise & "Compagnie" sur Cardenveil.'


def test_static_text_safety_and_values(generator):
    """Keep emphasis, paragraphs, zeroes and false while rejecting active HTML."""
    result = generator.value_html(
        {
            "cost": 0,
            "trained": False,
            "description": '<p onclick="evil()"><strong>Texte</strong><br>Suite</p>'
            '<script>alert(1)</script><img src=x onerror="evil()">',
        }
    )
    assert "<strong>Texte</strong><br>Suite</p>" in result
    assert "<dd>0</dd>" in result and "<dd>Non</dd>" in result
    assert all(word not in result for word in ["onclick", "onerror", "<script", "alert"])


def test_reject_path_traversal(generator):
    """Never let a character identifier write outside its generated directory."""
    for identifier in ["../outside", "/outside", "a/b", "..", ""]:
        with pytest.raises(ValueError):
            generator.character_url(identifier)


def test_static_routes_in_browser(tmp_path):
    """Use the same CDP browser harness as the interactive app on Windows."""
    browser = next((str(p) for p in [
        Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
        Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
    ] if p.is_file()), shutil.which("chromium"))
    node = shutil.which("node")
    if not browser or not node or not (ROOT / "web/public/personnages/zotaru/index.html").is_file():
        pytest.skip("Build the catalogue and install Node/Chromium for route checks")
    result = subprocess.run([node, str(ROOT / "web/atelier-app/tests/static-routes-browser.mjs")],
                            cwd=ROOT, env={**os.environ, "CHROME_PATH": browser},
                            capture_output=True, encoding="utf-8", errors="replace", timeout=90)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "PASS:" in result.stdout
