#!/bin/sh
set -eu
export PYTHONPATH="${PYTHONPATH:-}:src"
# Le bestiaire exporte ses fiches PDF avec PyMuPDF et Pillow, comme en local.
python -m pip install --quiet --disable-pip-version-check ".[pdf-assets]"
# Publication depuis la Forge : textes sans traduction affichés en français au lieu de bloquer le build.
export CARDENVEIL_I18N_FALLBACK="${CARDENVEIL_I18N_FALLBACK-1}"
# Pages pas encore publiées : leurs liens disparaissent et leurs URL renvoient à l'accueil.
# Retirer un identifiant de cette liste pour publier la page. Le site local reste complet.
export CARDENVEIL_HIDDEN_PAGES="${CARDENVEIL_HIDDEN_PAGES-combat,aventures,gm}"
python web/publication.py prepare
python web/metadata.py init
python web/metadata.py validate
python web/build.py
(cd web/atelier-app && npm ci && npm run build && npm run build:mcp)
(cd web/initiative-app && npm ci && npm test && npm run build:cardenveil)
python web/publication.py finalize
