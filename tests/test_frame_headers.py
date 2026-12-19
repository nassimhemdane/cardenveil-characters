"""Seule la vue joueur de l'Initiative peut être intégrée par l'extension Owlbear."""
from pathlib import Path

HEADERS = Path(__file__).resolve().parents[1] / "web/_headers"


def rules() -> dict[str, list[str]]:
    parsed, current = {}, None
    for line in HEADERS.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not line[0].isspace():
            current = parsed.setdefault(line.strip(), [])
        else:
            current.append(line.strip())
    return parsed


def test_site_stays_same_origin() -> None:
    assert "X-Frame-Options: SAMEORIGIN" in rules()["/*"]


def test_player_view_allows_the_owlbear_extension() -> None:
    for path in ("/initiative/player", "/initiative/player.html"):
        headers = rules()[path]
        assert "! X-Frame-Options" in headers
        policy = next(h for h in headers if h.startswith("Content-Security-Policy:"))
        for origin in ("'self'", "https://cardenveil.netlify.app", "https://www.owlbear.rodeo"):
            assert origin in policy.split()
