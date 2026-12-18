"""Add the Combat entry to generated pages; the Atelier build supplies its app."""
import re
from pathlib import Path


def integrate_combat_page(public: Path) -> None:
    for path in public.rglob('*.html'):
        if {'assets', 'atelier', 'combat'} & set(path.relative_to(public).parts):
            continue
        html = path.read_text(encoding='utf-8')

        def update(match):
            header = match.group(0)
            if 'href="/combat/"' not in header:
                header = re.sub(r'(<a\b[^>]*href="/atelier/"[^>]*>.*?</a>)',
                                r'\1<a href="/combat/">Combat</a>', header, count=1)
            return header

        result = re.sub(r'<header\b.*?</header>', update, html, flags=re.S)
        if result != html:
            path.write_text(result, encoding='utf-8')
