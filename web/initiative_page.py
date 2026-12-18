"""Integrate Cardenveil Initiative into generated site navigation."""
import re
from pathlib import Path


def integrate_initiative_page(public: Path) -> None:
    for path in public.rglob("*.html"):
        relative = set(path.relative_to(public).parts)
        if {"initiative", "assets"} & relative:
            continue
        html = path.read_text(encoding="utf-8")

        def update_header(match: re.Match) -> str:
            header = match.group(0)
            english = path.relative_to(public).parts[:1] == ("en",)
            prefix = "/en" if english else ""
            labels = (
                ("Characters", "Statistics", "Rules & docs", "Workshop", "Initiative", "GM Agent")
                if english else
                ("Personnages", "Statistiques", "Règles & docs", "Atelier", "Initiative", "Agent MJ")
            )
            hrefs = (f"{prefix}/", f"{prefix}/statistiques/", f"{prefix}/regles/",
                     "/atelier/", "/initiative/", f"{prefix}/gm/")
            navigation = "<nav>" + "".join(
                f'<a href="{href}">{label}</a>' for href, label in zip(hrefs, labels)
            ) + "</nav>"
            primary = re.search(r"<nav(?![^>]*language-switch)[^>]*>.*?</nav>", header, re.S)
            if primary:
                return header[:primary.start()] + navigation + header[primary.end():]
            return header.replace("</header>", navigation + "</header>")

        updated = re.sub(r"<header\b.*?</header>", update_header, html, flags=re.S)
        if updated != html:
            path.write_text(updated, encoding="utf-8")
