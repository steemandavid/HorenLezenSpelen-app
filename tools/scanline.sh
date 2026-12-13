#!/usr/bin/env bash
# Scan one staff line of a photo with notescan.py and write the overlay (indices next to the heads)
# in two readable halves. Usage: tools/scanline.sh PHOTO y0 y1 NAME [x0 x1]
# y0 y1 x0 x1 are fractions (0..1) of the auto-oriented image; the frame must hold ONE staff line.
# Output: NAME:a.png and NAME:b.png in $SCAN_OUT (default /tmp/claude-1000/fotos), plus the list of heads.
F="$1"; Y0=$2; Y1=$3; N=$4; X0=${5:-0.03}; X1=${6:-0.97}
OUT="${SCAN_OUT:-/tmp/claude-1000/fotos}"
mkdir -p "$OUT"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/tools/.venv/bin/python" "$ROOT/tools/notescan.py" "$F" "$X0" "$Y0" "$X1" "$Y1" --out "$OUT/$N.png" | awk '$1 ~ /^[0-9]+$/ {printf "%s:%s%s@%s ", $1,$6,$7,$3} END{print ""}'
"$ROOT/tools/.venv/bin/python" - "$OUT/$N.png" "$OUT/$N" <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]); w, h = im.size
for suffix, box in (('a', (0, 0, w // 2 + 40, h)), ('b', (w // 2 - 40, 0, w, h))):
    part = im.crop(box)
    if part.width > 1900:
        part = part.resize((1900, int(part.height * 1900 / part.width)), Image.LANCZOS)
    part.save(f'{sys.argv[2]}{suffix}.png')
PY
