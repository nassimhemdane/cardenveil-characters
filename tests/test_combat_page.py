"""Combat must remain reachable through the generated site's real headers."""
import importlib
from pathlib import Path


def test_combat_navigation_is_idempotent_and_preserves_other_links(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / 'web'))
    integrate = importlib.import_module('combat_page').integrate_combat_page
    for locale in ['', 'en']:
        target = tmp_path / locale / 'index.html'
        target.parent.mkdir(exist_ok=True)
        target.write_text('<header><nav><a href="/atelier/">Atelier</a>'
                          '<a href="/initiative/">Initiative</a></nav></header>', encoding='utf-8')
    integrate(tmp_path)
    first = (tmp_path / 'index.html').read_text(encoding='utf-8')
    integrate(tmp_path)
    assert (tmp_path / 'index.html').read_text(encoding='utf-8') == first
    assert first.count('href="/combat/"') == 1
    assert 'href="/atelier/"' in first and 'href="/initiative/"' in first
    assert 'href="/combat/"' in (tmp_path / 'en/index.html').read_text(encoding='utf-8')
