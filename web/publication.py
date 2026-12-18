"""Masque en ligne les pages pas encore publiées, sans toucher au site local.

La liste vient de la variable CARDENVEIL_HIDDEN_PAGES (identifiants séparés par des
virgules, par exemple ``combat,aventures,gm``), définie par ``web/cloudflare-build.sh``.
Sans cette variable, rien n'est masqué.

- ``prepare`` retire les liens masqués de ``web/navigation.html`` avant les builds, pour
  que toutes les pages (statiques, Atelier, Forge, Initiative) embarquent la même barre.
  À n'utiliser que dans une copie jetable du dépôt, comme celle de Cloudflare Pages.
- ``finalize`` supprime les pages masquées de ``web/public``, retire les liens restants
  et écrit ``_redirects`` pour renvoyer leurs URL vers l'accueil.
"""
import os
import re
import shutil
import sys
from pathlib import Path

WEB = Path(__file__).parent
PUBLIC = WEB / "public"
# Le guide des règles de l'accueil dépend de l'API locale de l'Agent MJ.
GM_WIDGET = (
    r'<section class="rules-chat"[^>]*>.*?</section>',
    r'<link rel="stylesheet" href="/rules-chat\.css">',
    r'<script src="/rules-chat\.js" defer></script>',
    r'<script src="/gm\.js" defer></script>',
)


def hidden_pages(environ=os.environ) -> tuple[str, ...]:
    raw = environ.get("CARDENVEIL_HIDDEN_PAGES", "")
    return tuple(dict.fromkeys(part.strip().strip("/") for part in raw.split(",") if part.strip()))


def strip_links(html: str, hidden) -> str:
    for slug in hidden:
        html = re.sub(rf'<a\b[^>]*href="(?:/en)?/{re.escape(slug)}/[^"]*"[^>]*>.*?</a>', "", html, flags=re.S)
        if slug == "gm":
            for pattern in GM_WIDGET:
                html = re.sub(pattern, "", html, flags=re.S)
    return html


def prepare(hidden, web: Path = WEB) -> None:
    navigation = web / "navigation.html"
    html = navigation.read_text(encoding="utf-8")
    updated = strip_links(html, hidden)
    if updated != html:
        navigation.write_text(updated, encoding="utf-8")


def finalize(hidden, public: Path = PUBLIC) -> None:
    for slug in hidden:
        for folder in (public / slug, public / "en" / slug):
            if folder.is_dir():
                shutil.rmtree(folder)
    for path in public.rglob("*.html"):
        html = path.read_text(encoding="utf-8")
        updated = strip_links(html, hidden)
        if updated != html:
            path.write_text(updated, encoding="utf-8")
    rules = []
    for slug in hidden:
        for prefix, home in (("", "/"), ("/en", "/en/")):
            rules += [f"{prefix}/{slug} {home} 302", f"{prefix}/{slug}/* {home} 302"]
    redirects = public / "_redirects"
    existing = redirects.read_text(encoding="utf-8").splitlines() if redirects.is_file() else []
    lines = existing + [rule for rule in rules if rule not in existing]
    if lines:
        redirects.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    pages = hidden_pages()
    if command == "prepare":
        prepare(pages)
    elif command == "finalize":
        finalize(pages)
    else:
        sys.exit("usage: publication.py prepare|finalize")
    print(f"Pages masquées en ligne : {', '.join(pages) or 'aucune'}")
