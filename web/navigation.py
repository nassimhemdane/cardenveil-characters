"""Use the same primary menu as the standalone apps, preserving localized links."""
import re
import shutil
from pathlib import Path

WEB = Path(__file__).parent
STYLESHEET = '<link rel="stylesheet" href="/navigation.css">'


def publish_navigation(public: Path):
    shutil.copyfile(WEB / "navigation.css", public / "navigation.css")
    template = (WEB / "navigation.html").read_text(encoding="utf-8")
    primary, switch = template.split('<nav class="language-switch"')
    fallback = '<nav class="language-switch"' + switch
    for path in public.rglob("*.html"):
        parts = path.relative_to(public).parts
        if parts[0] in {"assets", "initiative", "atelier", "combat", "forge"}:
            continue
        html = path.read_text(encoding="utf-8")
        header = re.search(r'<header class="site-header"[^>]*>.*?</header>', html, re.S)
        if not header:
            continue
        original = header.group()
        menu = primary
        if parts[0] == "en":
            labels = {
                "Navigation principale": "Main navigation", "Personnages": "Characters",
                "Statistiques": "Statistics", "Règles & docs": "Rules & docs",
                "Atelier": "Workshop", "Bestiaire": "Bestiary", "Aventures": "Adventures", "Agent MJ": "GM Agent",
            }
            for french, english in labels.items():
                menu = menu.replace(french, english)
            for url in ("/", "/statistiques/", "/regles/", "/gm/"):
                menu = menu.replace(f'href="{url}"', f'href="/en{url}"')
        if "data-home" in original:
            menu = menu.replace('class="brand"', 'class="brand" data-home')
        section = parts[1] if parts[0] == "en" else parts[0]
        prefix = "/en" if parts[0] == "en" else ""
        route = prefix + ("/" if section in ("index.html", "personnages") else f"/{section}/")
        brand, links = menu.split("</a>", 1)
        links = links.replace(f'href="{route}"', f'href="{route}" aria-current="page"', 1)
        language = re.search(r'<!-- language-switch -->.*?<!-- /language-switch -->', original, re.S)
        selector = language.group() if language else fallback.replace("__CURRENT__", route)
        bar = f'<header class="site-header" id="cv-navigation">{brand}</a>{links}{selector}</header>'
        updated = html[:header.start()] + bar + html[header.end():]
        if STYLESHEET not in updated:
            updated = updated.replace("</head>", STYLESHEET + "</head>", 1)
        if updated != html:
            path.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    publish_navigation(WEB / "public")
