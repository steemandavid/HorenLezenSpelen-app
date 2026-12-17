#!/usr/bin/env bash
# Notes from a scan with Audiveris (docs/scanplan.md): omr.sh OUTDIR IMAGE|PDF...
# Writes OUTDIR/<name>.mxl (MusicXML) per input. Tesseract (nld, eng) reads the words in the score.
# Audiveris refuses images over 20 megapixels: a 600 dpi A4 scan (35 MP) is first scaled to 400 dpi
# (15 MP; measured 2026-12-17, good results). The scaled copy goes to a temporary folder, same name.
set -euo pipefail
out="$1"; shift
mkdir -p "$out"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
inputs=()
for f in "$@"; do
  case "$f" in
    *.tif|*.tiff|*.png|*.jpg|*.jpeg)
      read -r w h < <(identify -format '%w %h\n' "$f" 2>/dev/null | head -1)
      if [ $((w * h)) -gt 20000000 ]; then
        g="$tmp/$(basename "$f")"
        convert "$f" -resize 66.667% -density 400 -units PixelsPerInch -compress zip "$g" 2>/dev/null
        inputs+=("$g"); continue
      fi;;
  esac
  inputs+=("$f")
done
# full tessdata (with the legacy engine Audiveris needs), downloaded from github.com/tesseract-ocr/tessdata
export TESSDATA_PREFIX="$(cd "$(dirname "$0")" && pwd)/.tessdata"
/opt/audiveris/bin/Audiveris -batch -export -option org.audiveris.omr.text.Language.defaultSpecification=nld+eng -output "$out" "${inputs[@]}"
