"""Publish translated adventures (local use) as an « Aventures » tab linked to the bestiary and Initiative.

Sources live outside the public site: `PDF traduction/<adventure>.md` plus the original maps.
The Markdown subset is rendered with the rules renderer (`fragmented_rules.Markdown`).
"""

from __future__ import annotations

import re
import shutil
from html import escape
from pathlib import Path

from fragmented_rules import Markdown

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "PDF traduction"
ORIGINAL = SOURCE / "extrait" / "The Secrets of Skyhorn Lighhouse V8-1"
NAV = (
    '<header class="site-header"><a class="brand" href="/">CARDENVEIL</a>'
    '<nav><a href="/">Personnages</a><a href="/statistiques/">Statistiques</a><a href="/regles/">Règles & docs</a>'
    '<a href="/atelier/">Atelier</a><a href="/combat/">Combat</a><a href="/initiative/">Initiative</a>'
    '<a href="/bestiaire/">Bestiaire</a><a href="/aventures/" aria-current="page">Aventures</a><a href="/gm/">Agent MJ</a></nav></header>'
)

ADVENTURES = [
    {
        "slug": "phare-de-skyhorn",
        "titre": "Les secrets du phare de Skyhorn",
        "markdown": "Les secrets du phare de Skyhorn.md",
        "pdf": "Les secrets du phare de Skyhorn.pdf",
        "auteur": "Kelsey Dionne — The Arcane Library",
        "resume": "Une aventure portuaire pour 4 ou 5 personnages de niveau 5 : un phare assiégé par des anguillins, "
                  "des grottes inondées et un bol magique qui invoque des élémentaires de l’eau.",
        "niveau": "Niveau 5 · 4–5 joueurs",
        "couverture": ORIGINAL / "The Secrets of Skyhorn Lighthouse Cover.jpg",
        "cartes": {
            "docks": ("Les docks", ORIGINAL / "The Secrets of Skyhorn Lighthouse Maps/The Secrets of Skyhorn Lighthouse Labeled Maps/Docks.jpg"),
            "annabel-lee": ("L’Annabel Lee", ORIGINAL / "The Secrets of Skyhorn Lighthouse Maps/The Secrets of Skyhorn Lighthouse Labeled Maps/The Annabel Lee.jpg"),
            "phare": ("Le phare de Skyhorn", ORIGINAL / "The Secrets of Skyhorn Lighthouse Maps/The Secrets of Skyhorn Lighthouse Labeled Maps/Skyhorn Lighthouse.jpg"),
            "grottes": ("Les grottes du phare", ORIGINAL / "The Secrets of Skyhorn Lighthouse Maps/The Secrets of Skyhorn Lighthouse Labeled Maps/Skyhorn Lighthouse Caves.jpg"),
        },
        # Encounters as written in the adventure; counts follow the text and maps.
        "rencontres": [
            ("Rixe de forbans", "Gaspar, Neeno et 4 voyous", "capitaine-bandit:2,voyou:4"),
            ("Le monstre marin attaque", "Élémentaire de l’eau", "elementaire-deau"),
            ("Le phare assiégé", "4 anguillins, 2 chasseurs, puis 4 + 2 en renfort", "anguillin:8,anguillin-chasseur:4"),
            ("Les cavernes en contrebas", "3 requins chasseurs", "requin-chasseur:3"),
            ("Les otages", "2 anguillins près de la porte", "anguillin:2"),
            ("La salle d’invocation", "Le fléau et sa bande (composition indicative)", "anguillin-fleau,anguillin:4,anguillin-chasseur:2"),
            ("Accroche future", "Le chef du clan voisin", "anguillin-mande-tempete"),
        ],
    }
]


def picture(source: Path, target: Path, width: int = 2200) -> tuple[int, int] | None:
    """Copy a reduced JPEG of a heavy original map; return its size, or None if unavailable."""
    if not source.is_file():
        return None
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        from PIL import Image
        with Image.open(source) as image:
            image = image.convert("RGB")
            if image.width > width:
                image = image.resize((width, round(image.height * width / image.width)))
            if not target.is_file() or target.stat().st_mtime < source.stat().st_mtime:
                image.save(target, "JPEG", quality=82, optimize=True)
            return image.width, image.height
    except ImportError:
        shutil.copy2(source, target)
        return 1600, 1200


def shell(title: str, body: str, *, description: str) -> str:
    """Shared site shell; the adventure styles complete the catalogue styles."""
    return f'''<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} — Cardenveil</title>
<meta name="description" content="{escape(description)}">
<meta name="robots" content="noindex">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/aventures.css"></head><body class="aventures">
{NAV}
<main id="app" class="aventures-main">{body}</main>
<footer><span>CARDENVEIL</span><p>Traductions non officielles à usage privé. Les aventures restent la propriété de leurs auteurs.</p></footer>
</body></html>'''


def write_adventures(public: Path, bestiary_ids: set[str]) -> int:
    """Generate the index and one page per adventure whose translation is present."""
    root = public / "aventures"
    cards = []
    count = 0
    for adventure in ADVENTURES:
        markdown_path = SOURCE / adventure["markdown"]
        if not markdown_path.is_file():
            continue
        folder = root / adventure["slug"]
        folder.mkdir(parents=True, exist_ok=True)
        images = {}
        for key, (label, source) in adventure["cartes"].items():
            size = picture(source, folder / "cartes" / f"{key}.jpg")
            if size:
                images[key] = {"url": f"/aventures/{adventure['slug']}/cartes/{key}.jpg", "width": size[0], "height": size[1]}
        cover = picture(adventure["couverture"], folder / "couverture.jpg", 1400)
        cover_url = f"/aventures/{adventure['slug']}/couverture.jpg" if cover else ""
        pdf = SOURCE / adventure["pdf"]
        if pdf.is_file():
            shutil.copy2(pdf, folder / pdf.name)
        shutil.copy2(markdown_path, folder / markdown_path.name)
        renderer = Markdown(images, {identifier: f"/bestiaire/{identifier}/" for identifier in bestiary_ids})
        content = renderer.render(markdown_path.read_text(encoding="utf-8"), skip_title=True)
        # Map images open in full size in a new tab.
        content = re.sub(r'(<img class="rule-illustration" src="([^"]+)"[^>]*>)',
                         r'<a class="adventure-map" href="\2" target="_blank" rel="noopener">\1</a>', content)
        toc = "".join(f'<li><a href="#{escape(anchor)}">{escape(label)}</a></li>'
                      for level, anchor, label in renderer.outline if level == 2)
        encounters = "".join(
            f'<li><div><strong>{escape(name)}</strong><span>{escape(detail)}</span></div>'
            f'<a class="button" href="/initiative/?pnj={escape(query)}">Ouvrir dans Initiative</a></li>'
            for name, detail, query in adventure["rencontres"])
        downloads = "".join([
            f'<a class="button" href="{escape(pdf.name)}" download>PDF traduit</a>' if pdf.is_file() else "",
            f'<a class="button" href="{escape(markdown_path.name)}" download>Texte (Markdown)</a>',
        ])
        cover_img = f'<img src="{cover_url}" alt="">' if cover_url else ""
        hero = (f'<section class="adventure-hero">{cover_img}'
                f'<div><span class="eyebrow">Aventure · {escape(adventure["niveau"])}</span><h1>{escape(adventure["titre"])}</h1>'
                f'<p class="lede">{escape(adventure["resume"])}</p><p class="adventure-author">{escape(adventure["auteur"])} · traduction française non officielle</p>'
                f'<div class="actions">{downloads}</div></div></section>')
        body = (f'<a class="detail-back" href="/aventures/">← Toutes les aventures</a>{hero}'
                f'<div class="adventure-layout"><aside class="adventure-toc"><nav aria-label="Sommaire"><h2>Sommaire</h2><ol>{toc}</ol></nav>'
                f'<section class="adventure-encounters"><h2>Rencontres prêtes</h2><ul>{encounters}</ul></section></aside>'
                f'<article class="adventure-text">{content}</article></div>')
        (folder / "index.html").write_text(shell(adventure["titre"], body, description=adventure["resume"]), encoding="utf-8")
        cards.append(
            f'<a class="character-link" href="/aventures/{adventure["slug"]}/"><article class="card">'
            + (f'<img class="portrait" src="{cover_url}" alt="" loading="lazy">' if cover_url else '<div class="portrait empty">AVENTURE</div>')
            + f'<div class="card-body"><div class="card-title"><div><h3>{escape(adventure["titre"])}</h3>'
              f'<div class="identity">{escape(adventure["niveau"])}</div></div></div>'
              f'<p class="summary"><strong>Récit</strong>{escape(adventure["resume"])}</p>'
              f'<p class="creator">{escape(adventure["auteur"])}</p></div></article></a>')
        count += 1
    root.mkdir(parents=True, exist_ok=True)
    index = ('<section><div class="catalog-heading"><div><span class="eyebrow">Aventures</span><h1>Aventures traduites</h1>'
             '<p class="lede">Scénarios prêts à jouer, reliés au bestiaire Cardenveil et à l’outil Initiative.</p></div></div>'
             f'<div class="grid">{"".join(cards) or "<div class=empty-state>Aucune aventure traduite pour le moment.</div>"}</div></section>')
    (root / "index.html").write_text(shell("Aventures", index, description="Aventures traduites pour Cardenveil."), encoding="utf-8")
    return count


def integrate_aventures_page(public: Path) -> None:
    """Add the Aventures entry after Bestiaire in every generated header, idempotently."""
    for path in public.rglob("*.html"):
        if {"assets", "atelier", "combat", "initiative", "aventures"} & set(path.relative_to(public).parts):
            continue
        html = path.read_text(encoding="utf-8")
        english = path.relative_to(public).parts[:1] == ("en",)
        link = f'<a href="/aventures/">{"Adventures" if english else "Aventures"}</a>'

        def update(match: re.Match, link: str = link) -> str:
            header = match.group(0)
            if 'href="/aventures/"' not in header:
                header = re.sub(r'(<a\b[^>]*href="/bestiaire/"[^>]*>.*?</a>)', lambda found: found.group(1) + link, header, count=1)
            return header

        updated = re.sub(r"<header\b.*?</header>", update, html, flags=re.S)
        if updated != html:
            path.write_text(updated, encoding="utf-8")
