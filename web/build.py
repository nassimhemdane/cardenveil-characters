"""Generate the static Cardenveil character catalogue from canonical archives."""

from __future__ import annotations

import base64
import binascii
import hashlib
import io
import json
import re
import shutil
import zipfile
import sys
from pathlib import Path

from rules_pages import build_rules
from rag_index import build_rag_index
from static_pages import character_url, write_character, write_index
from statistics_pages import write_statistics
from bestiaire_pages import integrate_bestiaire_page, write_bestiary

from cardenveil.serialization import character_from_archive, character_to_dict

ROOT = Path(__file__).resolve().parents[1]
FINAL = ROOT / "Final"
WEB = ROOT / "web"
PUBLIC = WEB / "public"
DATA = PUBLIC / "data"
ASSETS = PUBLIC / "assets"
DOWNLOADS = PUBLIC / "downloads"
THUMBNAIL_SIZE = 132  # 44 px on screen, sharp on 3x phones
# The 48 editorial NPC conversions stay untouched in the passation folder; the build reads them in place.
BESTIARY = ROOT / "StatBlocGeneration" / "Cardenveil_Passation_Codex"
BESTIARY_SOURCE = BESTIARY / "02_bestiaire_et_convertisseur" / "sortie"
BESTIARY_IMAGES = BESTIARY / "03_images" / "images_48.json"


def _write_versioned_asset(member: str, content: bytes) -> str:
    """Give every image a content-derived URL so cached portraits never go stale."""
    path = Path(member)
    digest = hashlib.sha256(content).hexdigest()[:16]
    versioned = path.with_name(f"{path.stem}.{digest}{path.suffix}")
    target = PUBLIC / versioned
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return "/" + versioned.as_posix()


def _copy_asset(
    archive: zipfile.ZipFile,
    reference: str,
    fallback_member: str,
) -> str:
    if not reference:
        return ""
    if reference.startswith("data:"):
        header, separator, payload = reference.partition(",")
        if not separator or ";base64" not in header:
            raise ValueError(f"Image data URI non prise en charge: {header!r}")
        try:
            content = base64.b64decode(payload, validate=True)
        except (ValueError, binascii.Error) as error:
            raise ValueError("Image base64 invalide dans une archive") from error
        return _write_versioned_asset(fallback_member, content)
    if not reference.startswith("/assets/"):
        return ""
    member = reference.lstrip("/")
    actual = {name.casefold(): name for name in archive.namelist()}.get(member.casefold())
    if actual is None:
        return ""
    return _write_versioned_asset(member, archive.read(actual))


def _write_thumbnail(character_id: str, portrait: str) -> str:
    """Small square portrait for the phone catalogue ("" when it cannot be made)."""
    if not portrait:
        return ""
    try:
        from PIL import Image, ImageOps, UnidentifiedImageError
    except ImportError:  # Pillow is optional: the catalogue then shows the full portrait.
        return ""
    try:
        with Image.open(PUBLIC / portrait.lstrip("/")) as image:
            # Same framing as the page: full width, aligned on the top.
            thumbnail = ImageOps.fit(
                image.convert("RGBA"), (THUMBNAIL_SIZE, THUMBNAIL_SIZE),
                Image.Resampling.LANCZOS, centering=(0.5, 0),
            )
    except (OSError, UnidentifiedImageError) as error:
        print(f"Vignette ignorée pour {character_id} : {error}")
        return ""
    output = io.BytesIO()
    thumbnail.save(output, "WEBP", quality=80, method=6)
    return _write_versioned_asset(f"assets/{character_id}/thumb.webp", output.getvalue())


def _prune_stale_pictos(characters: list[dict[str, object]]) -> None:
    """Drop pictograms whose ability changed (e.g. after a Forge publication).

    The mapping is keyed by ability position; an entry is kept only while the ability at that
    position still has the name the pictogram was chosen for. The sheet then shows its illustration.
    """
    path = PUBLIC / "pictos" / "mapping.json"
    if not path.is_file():
        return
    document = json.loads(path.read_text(encoding="utf-8"))
    by_id = {character["id"]: character for character in characters}
    removed = []
    for character_id, entries in document.get("characters", {}).items():
        character = by_id.get(character_id)
        if character is None:
            continue
        for key in list(entries):
            if key == "totem":
                current = (character.get("totem") or {}).get("nom")
            else:
                capacities = character.get("capacities") or []
                index = int(key) - 1 if key.isdigit() else -1
                current = capacities[index].get("name") if 0 <= index < len(capacities) else None
            if str(entries[key].get("name") or "").strip() != str(current or "").strip():
                removed.append(f"{character_id}:{key}")
                del entries[key]
    if removed:
        path.write_text(json.dumps(document, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"Pictogrammes retirés (capacité modifiée) : {', '.join(removed)}")


def build() -> None:
    metadata_path = WEB / "catalog-metadata.json"
    metadata_document = json.loads(metadata_path.read_text(encoding="utf-8"))
    metadata = metadata_document.get("characters", {})
    allowed_classes = set(metadata_document.get("classVocabulary", []))
    DATA.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    characters: list[dict[str, object]] = []

    for source in sorted(FINAL.glob("*.zip")):
        character = character_from_archive(source)
        payload = character_to_dict(character)
        with zipfile.ZipFile(source) as archive:
            payload["portrait"] = _copy_asset(
                archive, character.portrait, f"assets/{character.id}/portrait.png"
            )
            payload["totem"]["image"] = _copy_asset(
                archive, character.totem.image, f"assets/{character.id}/totem.png"
            )
            for index, (capacity, original) in enumerate(
                zip(payload["capacities"], character.capacities, strict=True), start=1
            ):
                capacity["image"] = _copy_asset(
                    archive,
                    original.image,
                    f"assets/{character.id}/capacity-{index}.png",
                )
        catalog = metadata.get(character.id, {})
        character_classes = catalog.get("class", [])
        if isinstance(character_classes, str):
            character_classes = [character_classes] if character_classes else []
        if not isinstance(character_classes, list) or any(
            item not in allowed_classes for item in character_classes
        ):
            raise ValueError(
                f"Classe non normalisée pour {character.id}: {character_classes!r}"
            )
        payload["catalog"] = catalog
        payload["download"] = f"/downloads/{source.name}"
        payload["printUrl"] = f"/print.html?character={character.id}"
        payload["pageUrl"] = character_url(character.id)
        write_character(PUBLIC, payload)
        characters.append(payload)
        shutil.copy2(source, DOWNLOADS / source.name)

    _prune_stale_pictos(characters)
    # Kept apart from characters.json, whose entries are imported as character sheets.
    thumbnails = {c["id"]: _write_thumbnail(c["id"], c["portrait"]) for c in characters}
    (DATA / "thumbnails.json").write_text(
        json.dumps({key: url for key, url in thumbnails.items() if url}, separators=(",", ":")),
        encoding="utf-8",
    )
    (DATA / "characters.json").write_text(
        json.dumps(characters, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    # Small server-side recommendation context: no image data or full sheet parsing per request.
    recommendations = []
    for character in characters:
        catalog = character.get("catalog", {})
        facts = [catalog.get("gameplaySummary"), catalog.get("loreSummary"),
                 character.get("totem", {}).get("description"),
                 *[f"{a['name']}: {a['description']}" for a in character.get("capacities", [])]]
        recommendations.append({"id": character["id"], "name": character["identity"]["nom"],
            "difficulty": catalog.get("difficulty"), "classes": catalog.get("class", []),
            "facts": re.sub(r"\s+", " ", " | ".join(str(v) for v in facts if v))[:1100]})
    (DATA / "recommendation-catalog.json").write_text(
        json.dumps(recommendations, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    embeddings_path = WEB / 'rag/embeddings.json'
    embeddings = json.loads(embeddings_path.read_text(encoding='utf-8')) if embeddings_path.exists() else None
    rag = build_rag_index(characters, embeddings)
    (DATA / 'rag-index.json').write_text(json.dumps(rag, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    write_index(PUBLIC, characters)
    write_statistics(PUBLIC, characters)
    build_rules(ROOT, PUBLIC)
    from localization import build as build_bilingual
    build_bilingual(PUBLIC, characters, collect_only='--collect-translations' in sys.argv)
    headers = WEB / "_headers"
    if headers.is_file():
        shutil.copy2(headers, PUBLIC / "_headers")
    from atelier_page import integrate_atelier_page
    integrate_atelier_page(PUBLIC)
    from initiative_page import integrate_initiative_page
    integrate_initiative_page(PUBLIC)
    from combat_page import integrate_combat_page
    integrate_combat_page(PUBLIC)
    if BESTIARY_SOURCE.is_dir():
        creatures = write_bestiary(PUBLIC, BESTIARY_SOURCE, BESTIARY_IMAGES)
        integrate_bestiaire_page(PUBLIC)
        print(f"Generated {len(creatures)} bestiary creatures in {PUBLIC / 'bestiaire'}")
        from aventures_pages import write_adventures
        adventures = write_adventures(PUBLIC, {entry["id"] for entry in creatures})
        print(f"Generated {adventures} translated adventure(s) in {PUBLIC / 'aventures'}")
    else:
        print(f"Bestiary source missing, pages skipped: {BESTIARY_SOURCE}")
    from navigation import publish_navigation
    publish_navigation(PUBLIC)
    print(f"Generated {len(characters)} characters in {PUBLIC}")


if __name__ == "__main__":
    build()
