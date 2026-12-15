#!/usr/bin/env bash
# Bouwt de app en zet ze op https://www.steeman.be/trompet/ (achter login).
# FTP-gegevens komen uit ~/.netrc (machine ftp.steeman.be). Gebruik: tools/deploy.sh [--no-audio]
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
REMOTE="ftp://ftp.steeman.be/trompet"
(cd app && npx vite build >/dev/null 2>&1)
tools/build_demo.sh >/dev/null 2>&1 || { echo "FOUT: demo-build mislukt (tools/build_demo.sh)"; exit 1; }
up() { curl -sS --connect-timeout 20 --retry 3 --netrc --ftp-create-dirs -T "$1" "$REMOTE/$2"; }
# eerst de beveiliging, dan pas de inhoud
up deploy/.htpasswd .htpasswd
up deploy/htaccess .htaccess
up deploy/data-htaccess data/.htaccess   # sync data: never readable over the web
cd app/dist
find . -type f | sed 's|^\./||' | sort | while read -r f; do
  if [[ "${1:-}" == "--no-audio" && "$f" == audio/* ]]; then continue; fi
  echo "upload $f"; up "$f" "$f"
done
# de demo (zonder login, enkel het eigen voorbeeldstuk): eerst zijn eigen .htaccess
up "$ROOT/deploy/demo-htaccess" demo/.htaccess
(cd "$ROOT/app/dist-demo" && find . -type f | sed 's|^\./||' | sort | while read -r f; do up "$f" "demo/$f"; done)
echo "klaar: https://www.steeman.be/trompet/ (demo: /trompet/demo/)"
