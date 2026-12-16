#!/usr/bin/env bash
# Bouwt de demo (SPEC §4.15) in app/dist-demo: de app met enkel het eigen voorbeeldstuk uit demo/
# (geen materiaal uit het boek), zonder sync en zonder service worker. tools/deploy.sh zet hem op
# https://www.steeman.be/trompet/demo/ (zonder login).
set -euo pipefail
cd "$(dirname "$0")/.."
tools/.venv/bin/python tools/build_content.py demo >/dev/null
rm -rf app/.demo-public app/dist-demo
mkdir -p app/.demo-public/content
cp app/public/trompet-v2-64.png app/public/trompet-v2-180.png app/public/trompet-v2-192.png app/public/trompet-v2-512.png app/.demo-public/
sed -e 's/"name": "\([^"]*\)"/"name": "\1 (demo)"/' -e 's/"short_name": "\([^"]*\)"/"short_name": "\1 demo"/' app/public/manifest.webmanifest > app/.demo-public/manifest.webmanifest
cp -r app/.demo-content/demo app/.demo-public/content/demo
cp -r app/public/klank app/.demo-public/klank # the recordings of the trumpet sounds (not from the book)
cp deploy/demo-welkom.html app/.demo-public/welkom.html
(cd app && VITE_DEMO=1 npx vite build >/dev/null)
# controle: niets anders dan de app, de iconen en het eigen voorbeeldstuk
bad=$(cd app/dist-demo && find . -type f | sed 's|^\./||' | grep -v -E '^(index\.html|welkom\.html|manifest\.webmanifest|trompet-v2-(64|180|192|512)\.png|klank/(FluidR3_GM|MusyngKite|FatBoy)/[0-9]+\.mp3|assets/[^/]+\.(js|css|wasm)|content/demo/(index\.json|lessen\.json|d[0-9]+-[a-z0-9-]+\.(json|musicxml)))$' || true)
if [[ -n "$bad" ]]; then echo "FOUT: onverwachte bestanden in de demo:"; echo "$bad"; exit 1; fi
if grep -rqE 'deel1|sync\.php' app/dist-demo/content; then echo "FOUT: verwijzing naar het boek in de demo-inhoud"; exit 1; fi
echo "demo klaar: app/dist-demo ($(find app/dist-demo -type f | wc -l) bestanden)"
