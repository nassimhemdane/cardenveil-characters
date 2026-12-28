"""One printable A4 page per public bestiary entry, using the PJ print styles."""

import hashlib
import json
import math
import re
import zlib
from functools import lru_cache
from pathlib import Path
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile

import bestiary_icons
from bestiary_icons import PUBLIC, match_icon

from cardenveil.exporters import pdf as pj

WIDTH = pj.PAGE_WIDTH - 2 * pj.MARGIN
COLUMN = (WIDTH - pj.GAP) / 2
TOP, BOTTOM = 180, 784


def joined(values, separator=" · "):
    return separator.join(str(v) for v in values if v is not None and v != "")


def weapon_line(npc, w):
    score = npc["stats"].get(w.get("caracteristique"), 10)
    bonus = w.get("bonusTotal", (score - 10) // 2 + w.get("bonusDegats", 0))
    die = str(w.get("de") or "")
    if die.isdigit():
        die = "d" + die
    return joined(
        [
            w["nom"],
            f"{die} {bonus:+}" if die else "",
            joined(w.get("typeDegats", [])),
            joined(w.get("proprietes", [])),
        ]
    )


def chosen_icon(item, name, description):
    """Pictogram prepared in the Forge when there is one, otherwise the automatic match."""
    path = PUBLIC / item.get("picto", "").lstrip("/")
    return path if item.get("picto") and path.is_file() else match_icon(name, description)


def cards(npc):
    """Keep combat text intact. Exclude private notes and conversion diagnostics."""
    p = npc["passives"]
    defense = npc["defense"]
    details = []
    for label, values in [
        ("Résistance mineure", defense.get("resistancesMineures")),
        ("Résistance majeure", defense.get("resistancesMajeures")),
        ("Immunités", defense.get("immunites")),
        ("États immunisés", defense.get("immunitesConditions")),
        ("Vulnérabilité mineure", defense.get("vulnerabilitesMineures")),
        ("Vulnérabilité majeure", defense.get("vulnerabilitesMajeures")),
        ("Sens", p.get("sens")),
        ("Déplacement", p.get("modesDeplacement")),
        ("Langues", p.get("langues")),
        ("Maîtrises", npc.get("skills", {}).get("maitrisees")),
    ]:
        if values:
            details.append(label + " · " + joined(values, ", "))
    if details:
        yield "Défenses et aptitudes", "\n".join(details), None, False
    if npc["weapons"]:
        yield "Dégâts de base", "\n".join(weapon_line(npc, w) for w in npc["weapons"]), None, False
    directive = npc.get("directive") or {}
    if directive.get("description"):
        yield "Doctrine", directive["description"], None, False
    for t in p.get("traits", []):
        yield t["nom"], t["description"], None, False
    totem = npc.get("totem")
    if totem:
        yield (
            "Totem · " + totem["nom"],
            totem["description"],
            chosen_icon(totem, totem["nom"], totem["description"]),
            False,
        )
    for a in npc["capacities"]:
        code, cost = a.get("code", ""), a.get("cost") or {}
        category = {"R": "Assaut", "N": "Manœuvre"}.get(code[:1], "")
        price = cost.get("total")
        meta = joined(
            [
                a.get("usage"),
                "Concentration" if a.get("concentration") else "",
            ]
        )
        body = a.get("description", "")
        extra = []
        if a.get("trigger") and a["trigger"] not in body:
            extra.append(a["trigger"])
        for d in a.get("damage", []):
            mode, value = d["mode"], str(d["value"]).replace(".", ",")
            expr = value + {"DB": " DB", "VB": "d6"}.get(mode, " dégâts fixes")
            if expr.lower() not in body.lower().replace(".", ","):
                extra.append(joined([expr, d.get("damageType")]))
        save = a.get("save") or {}
        if save.get("dc") and str(save["dc"]) not in body:
            extra.append(
                joined([save.get("skill"), "DC " + str(save["dc"]), save.get("effectOnFail")])
            )
        yield (
            joined([a["name"], meta]),
            joined([joined(extra), body], "\n"),
            chosen_icon(a, a["name"], body),
            (category + " " + code[1:] if category else "", price, code.startswith("R")),
        )


@lru_cache(maxsize=2)
def font(name):
    # Measure accented glyphs directly. Byte-count truncation can understate French line lengths.
    return pj._load_pymupdf().Font(name)


@lru_cache(maxsize=2048)
def glyph_width(face, char):
    return font(face).text_length(char, fontsize=1)


def text_width(text, size, face="helv"):
    return size * sum(glyph_width(face, c) for c in text)


def lines_for(text, width, size, dense, indent=0, inset_lines=0):
    clean = pj._printable_pdf_text(pj._plain(text))
    if dense:
        clean = re.sub(r"\s*\n+\s*", " · ", clean)
    output = []
    for paragraph in clean.splitlines():
        line = ""
        words = []
        for word in paragraph.split():
            limit = width - indent
            while text_width(word, size) > limit:
                split = max(1, int(len(word) * limit / text_width(word, size)) - 1)
                words.append(word[:split])
                word = word[split:]
            words.append(word)
        for word in words:
            candidate = (line + " " + word).strip()
            if text_width(candidate, size) > width - (indent if len(output) < inset_lines else 0):
                output.append(line)
                line = word
            else:
                line = candidate
        if line:
            output.append(line)
    return output


def leading(size):
    return size * (1.15 if size < 7.5 else 1.24)


def fit(cards, count=2):
    """Measure whole cards, then choose a column break preserving reading order."""
    scale = WIDTH / (count * COLUMN + (count - 1) * pj.GAP)
    available = (BOTTOM - TOP) / scale
    for quarter in range(44, 18, -1):
        size = quarter / 4
        dense = size < 7.5
        blocks = []
        for title, body, icon, badge in cards:
            side = max(26, size * 3.65) if icon else 0
            indent = side + 7 if icon else 0
            badge_width = (82 if badge[0] else 40) if badge else 0
            headings = wrap_title(title, COLUMN - 14 - indent - badge_width, size + 0.35)
            header = max(
                17 if badge else 13 if dense else 18, len(headings) * (size + 0.35) * 1.18 + 5
            )
            inset_lines = max(0, math.ceil((side + 4 - header) / (leading(size))))
            lines = lines_for(body, COLUMN - 14, size, dense, indent, inset_lines)
            height = max(side + 8, header + len(lines) * leading(size) + (5 if dense else 9))
            blocks.append((height, header, headings, lines, icon, badge, side, inset_lines))
        if count > 2:
            # Pack whole cards in reading order. Render only this grid at reduced
            # scale so the header, HP and footer stay at their usual size.
            columns = [[]]
            used = 0
            gap = 3 if dense else 5
            for block in blocks:
                if block[0] > available:
                    break
                if used + block[0] > available:
                    columns.append([])
                    used = 0
                columns[-1].append(block)
                used += block[0] + gap
            else:
                if len(columns) <= count:
                    return size, columns
            continue
        offsets = [0]
        for block in blocks:
            offsets.append(offsets[-1] + block[0] + (3 if dense else 5))
        split = min(range(len(offsets)), key=lambda i: abs(offsets[-1] - 2 * offsets[i]))
        if max(offsets[split], offsets[-1] - offsets[split]) - (3 if dense else 5) <= BOTTOM - TOP:
            return size, (blocks[:split], blocks[split:])
    if count < 4:
        return fit(cards, count + 1)
    raise ValueError("Le contenu dépasse une page A4")


def wrap_title(text, width, size):
    lines = [""]
    for word in pj._printable_pdf_text(text).split():
        candidate = (lines[-1] + " " + word).strip()
        if text_width(candidate, size, "hebo") > width:
            lines.append(word)
        else:
            lines[-1] = candidate
    return lines


@lru_cache(maxsize=400)
def icon_png(path):
    pdf = pj._load_pymupdf()
    with pdf.open(stream=path.read_bytes(), filetype="svg") as svg:
        return svg[0].get_pixmap(matrix=pdf.Matrix(0.22, 0.22), alpha=True).tobytes()


def draw_card(page, x, y, size, block):
    height, header, headings, lines, icon, badge, side, inset_lines = block
    offset = side + 7 if icon else 0
    pj._fill_rect(page, pj._rect(x, y, COLUMN, header), pj.PALE)
    pj._stroke_rect(page, pj._rect(x, y, COLUMN, height))
    if icon:
        pj._fill_rect(page, pj._rect(x + 3, y + 2, side + 4, side + 4), (1, 1, 1))
        page.insert_image(pj._rect(x + 5, y + 4, side, side), stream=icon_png(icon))
    if badge:
        label, price, red = badge
        color = pj.SUIT_COLORS["heart"] if red else pj.INK
        middle = y + header / 2
        if label:
            left = x + COLUMN - 83
            pj._fill_rect(page, pj._rect(left, middle - 7, 79, 14), color)
            pj._text(page, left + 3, middle - 4.9, label, 8, bold=True, color=(1, 1, 1))
            amount = str(price if price is not None else "-")
            pj._fill_rect(page, pj._rect(left + 57, middle - 6, 21, 12), (1, 1, 1))
            width = font("hebo").text_length(amount, fontsize=11)
            pj._text(
                page, left + 67.5 - width / 2, middle - 6.7, amount, 11, bold=True, color=color
            )
        else:
            pj._text(
                page,
                x + COLUMN - 38,
                middle - 5,
                "Gratuit" if not price else str(price),
                8,
                bold=True,
                color=pj.MUTED,
            )
    for i, line in enumerate(headings):
        pj._text(
            page, x + 7 + offset, y + 2.5 + i * (size + 0.35) * 1.18, line, size + 0.35, bold=True
        )
    for i, line in enumerate(lines):
        pj._text(
            page,
            x + 7 + (offset if i < inset_lines else 0),
            y + header + 2 + i * leading(size),
            line,
            size,
        )
    return y + height + (3 if size < 7.5 else 5)


def header(page, npc):
    identity, derived, defense = npc["identity"], npc["derived"], npc["defense"]
    name = identity["nom"]
    portrait = (PUBLIC / (npc.get("portrait") or "").lstrip("/")).resolve()
    box = pj._rect(24, 22, 78, 78)
    if portrait.is_relative_to(PUBLIC.resolve()) and portrait.is_file():
        if portrait.suffix == ".svg":
            with pj._load_pymupdf().open(portrait) as svg:
                image = svg[0].get_pixmap().tobytes()
        else:
            image = portrait.read_bytes()
        page.insert_image(box, stream=pj._print_image(image, box))
    else:
        pj._text(page, 46, 36, name[0], 36, bold=True, color=pj.ACCENT)
    pj._stroke_rect(page, box)
    pj._text(page, 114, 21, "CARDENVEIL    /    BESTIAIRE", 8, bold=True, color=pj.ACCENT)
    size = 20
    while text_width(pj._printable_pdf_text(name), size, "hebo") > 359:
        size -= 0.5
    pj._text(page, 113, 34, name, size, bold=True)
    subtitle = joined(
        [
            identity["rangLabel"],
            "Niveau " + str(identity["niveau"]),
            identity["typeCreature"],
            identity.get("tailleLabel"),
        ]
    )
    pj._text(page, 114, 60, subtitle, min(10, 450 / text_width(subtitle, 1)), color=pj.MUTED)
    pj._text(page, 490, 34, str(derived["pvMax"]) + " PV", 19, bold=True)
    r = npc["resources"]
    pj._text(
        page,
        114,
        80,
        joined(
            [
                f"Actions {r['actions']}",
                f"Bonus {r['bonusActions']}",
                f"Réactions {r['reactions']}",
                f"Pioche {npc['passives']['pioche']}",
                f"Ruptures {npc['legendaryBreaks']['nombre']}",
            ]
        ),
        10,
        bold=True,
    )
    for i, (label, key) in enumerate(
        zip(
            ("FORCE", "AGILITÉ", "ESPRIT", "SOCIAL"),
            ("force", "agilite", "esprit", "social"),
            strict=True,
        )
    ):
        width = (WIDTH - 18) / 4
        x = 24 + i * (width + 6)
        score = npc["stats"][key]
        box = pj._rect(x, 109, width, 34)
        pj._fill_rect(page, box, pj.PALE)
        pj._stroke_rect(page, box)
        pj._text(page, x + 7, 120, label, 8, bold=True, color=pj.MUTED)
        pj._text(page, x + 68, 115, score, 16, bold=True)
        pj._text(page, x + 97, 118, f"{(score - 10) // 2:+}", 11, bold=True, color=pj.ACCENT)
    fields = [
        ("Armure", defense.get("armure")),
        ("Parade", defense.get("parade")),
        ("Initiative", derived["initiative"]),
        ("Vitesse", derived.get("mouvement")),
        ("Contrôle", derived.get("zoneControle")),
        ("Perception", derived.get("seuilPerception")),
        ("Miss", derived.get("seuilMiss")),
        ("Critique", derived.get("seuilCritique")),
    ]
    for i, (label, value) in enumerate(fields):
        x = 24 + i * WIDTH / 8
        pj._text(page, x, 149, label, 8, color=pj.MUTED)
        text = (
            "-" if value is None else str(value).replace(".", ",") + (" m" if i in (3, 4) else "")
        )
        pj._text(page, x, 159, text, 9, bold=True)


def draw_columns(page, columns, size, left, top):
    for i, blocks in enumerate(columns):
        y = top
        for block in blocks:
            y = draw_card(page, left + i * (COLUMN + pj.GAP), y, size, block)


def export(npc, destination):
    pdf = pj._load_pymupdf()
    content = list(cards(npc))
    size, columns = fit(content)
    with pdf.open() as document:
        page = document.new_page(width=pj.PAGE_WIDTH, height=pj.PAGE_HEIGHT)
        pj._register_fonts(page)
        header(page, npc)
        if len(columns) == 2:
            draw_columns(page, columns, size, 24, TOP)
        else:
            width = len(columns) * (COLUMN + pj.GAP) - pj.GAP
            with pdf.open() as grid:
                canvas = grid.new_page(width=width, height=(BOTTOM - TOP) * width / WIDTH)
                pj._register_fonts(canvas)
                draw_columns(canvas, columns, size, 0, 0)
                page.show_pdf_page(pj._rect(24, TOP, WIDTH, BOTTOM - TOP), grid, 0)
        credit = npc.get("credit") or {}
        authors = sorted({icon.stem.split("--")[0] for _, _, icon, _ in content if icon})
        footer = []
        if credit:
            footer.append(
                joined(
                    [
                        "Illustration",
                        credit.get("titre"),
                        credit.get("auteur"),
                        credit.get("licence"),
                    ]
                )
            )
        if authors:
            footer.append(
                "Pictogrammes adaptés de game-icons.net · CC BY 3.0 · " + ", ".join(authors)
            )
        if npc.get("source", {}).get("cr") is not None:
            footer.append(
                "Adaptation du SRD 5.1 · Wizards of the Coast LLC · CC BY 4.0 · "
                "dnd.wizards.com/resources/systems-reference-document"
            )
        for i, line in enumerate(lines_for("\n".join(footer), WIDTH - 45, 6, False)):
            pj._text(page, 24, 792 + 7 * i, line, 6, color=pj.MUTED)
        pj._text(page, 550, 803, "1 / 1", 8, color=pj.MUTED)
        if str(credit.get("source", "")).startswith("https://"):
            page.insert_link(
                {"kind": pdf.LINK_URI, "from": pj._rect(24, 792, 490, 7), "uri": credit["source"]}
            )
        payload = document.tobytes(garbage=4, deflate=True, clean=True, no_new_id=True)
    with pdf.open(stream=payload, filetype="pdf") as check:
        if len(check) != 1 or not check[0].get_text():
            raise ValueError(npc["id"])
        for x, y, right, bottom, word, *_ in check[0].get_text("words"):
            if (
                right > pj.PAGE_WIDTH - 19
                or bottom > pj.PAGE_HEIGHT - 10
                or (TOP < y < BOTTOM and any(
                    x < edge < right
                    for edge in (pj.MARGIN + WIDTH * i / len(columns) for i in range(1, len(columns)))
                ))
            ):
                raise ValueError(f"{npc['id']} : débordement PDF ({word})")
    destination.parent.mkdir(exist_ok=True, parents=True)
    if not destination.exists() or destination.read_bytes() != payload:
        destination.write_bytes(payload)
    with pdf.open(stream=payload, filetype="pdf") as doc:
        preview = doc[0].get_svg_image(text_as_path=True)
    destination.with_suffix(".svg").write_text(preview, encoding="utf8")
    return size


def export_collection(items, public):
    """Reuse validated PDFs when a normal site launch rebuilds the catalogue."""
    folder = public / "pdfs/bestiaire"
    bundle = folder.with_suffix(".zip")
    licenses = PUBLIC / "pictos/LICENSES.txt"
    previous = {}
    if bundle.is_file():
        try:
            with ZipFile(bundle) as archive:
                if archive.comment and archive.testzip() is None:
                    previous = json.loads(
                        zlib.decompress(archive.comment)
                        if archive.comment.startswith(b"x")
                        else archive.comment
                    )
        except (BadZipFile, ValueError, zlib.error):
            pass
    shared = hashlib.sha256()
    for path in (
        Path(__file__),
        Path(pj.__file__),
        Path(bestiary_icons.__file__),
        licenses,
        PUBLIC / "pictos/mapping.json",
        bestiary_icons.ROOT / "Ontologies/cardenveil_ontology_v0.4/themes_visual.json",
        *sorted(bestiary_icons.ICONS.glob("*.svg")),
    ):
        shared.update(path.name.encode())
        shared.update(path.read_bytes())
    pending = []
    manifest = {}
    for npc, _, _ in items:
        path = folder / (npc["id"] + ".pdf")
        digest = shared.copy()
        digest.update(json.dumps(npc, sort_keys=True).encode())
        portrait = (PUBLIC / (npc.get("portrait") or "").lstrip("/")).resolve()
        if portrait.is_relative_to(PUBLIC.resolve()) and portrait.is_file():
            digest.update(portrait.read_bytes())
        key = digest.hexdigest()
        if (
            not path.is_file()
            or not path.with_suffix(".svg").is_file()
            or previous.get(path.name)
            != [
                key,
                hashlib.sha256(path.read_bytes()).hexdigest(),
            ]
        ):
            pending.append((npc, path))
            manifest[path.name] = [key, None]
        else:
            manifest[path.name] = previous[path.name]
    if len(pending) > 30:
        from concurrent.futures import ProcessPoolExecutor

        with ProcessPoolExecutor(max_workers=4) as pool:
            list(pool.map(export, *zip(*pending, strict=True)))
    else:
        for npc, path in pending:
            export(npc, path)
    for _, path in pending:
        manifest[path.name][1] = hashlib.sha256(path.read_bytes()).hexdigest()
    if manifest == previous and bundle.exists():
        return
    folder.mkdir(parents=True, exist_ok=True)
    temporary = bundle.with_suffix(".zip.tmp")
    with ZipFile(temporary, "w", compression=ZIP_DEFLATED) as archive:
        for name in manifest:
            archive.write(folder / name, name)
        archive.write(licenses, "LICENSES.txt")
        metadata = zlib.compress(json.dumps(manifest).encode())
        if len(metadata) <= 65535:
            archive.comment = metadata
    temporary.replace(bundle)
