#!/usr/bin/env bash
# Notes from a scan with Audiveris (docs/scanplan.md): omr.sh OUTDIR IMAGE|PDF...
# Writes OUTDIR/<name>.mxl (MusicXML) per input. Tesseract (nld, eng) reads the words in the score.
set -euo pipefail
out="$1"; shift
mkdir -p "$out"
# full tessdata (with the legacy engine Audiveris needs), downloaded from github.com/tesseract-ocr/tessdata
export TESSDATA_PREFIX="$(dirname "$0")/.tessdata"
/opt/audiveris/bin/Audiveris -batch -export -option org.audiveris.omr.text.Language.defaultSpecification=nld+eng -output "$out" "$@"
