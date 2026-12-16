#!/usr/bin/env python3
"""Compare an OMR result (MusicXML or .mxl, e.g. from Audiveris) with a checked transcription.

Used to measure the scan pipeline (docs/scanplan.md) on pieces that are already checked: how many
notes of the reference does the OMR get right? Per part (voice), both are flattened to a list of
notes and rests and aligned (difflib), then counted:
  - noten juist:  pitch and duration right
  - toonhoogte:   pitch right (whatever the duration)
  - ritme:        duration right (whatever the pitch)
Grace notes and chord notes beyond the first are left out. Repeats are not expanded (written order).

Usage: omrcompare.py REFERENCE.musicxml OMR.(mxl|musicxml) [--parts 2] [--verbose]
"""
import argparse
import difflib
import sys
import zipfile
import xml.etree.ElementTree as ET
from fractions import Fraction

STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def load(path):
    if path.endswith('.mxl'):
        z = zipfile.ZipFile(path)
        name = next(n for n in z.namelist() if n.endswith('.xml') and not n.startswith('META-INF'))
        return ET.fromstring(z.read(name))
    return ET.parse(path).getroot()


def strip_ns(root):
    for e in root.iter():
        if '}' in e.tag:
            e.tag = e.tag.split('}', 1)[1]
    return root


def parts(root):
    """Per part, and per staff within a part (Audiveris writes a duet as one part with two staves):
    a list of (measure index, 'midi' or 'r', duration in quarters)."""
    out = []
    for part in root.findall('part'):
        staves = sorted({n.findtext('staff', '1') for n in part.iter('note')}) or ['1']
        for st in staves:
            out.append(staff_seq(part, st))
    return out


def staff_seq(part, st):
    seq, div = [], 1
    for mi, m in enumerate(part.findall('measure')):
        d = m.find('attributes/divisions')
        if d is not None:
            div = int(d.text)
        for n in m.findall('note'):
            if n.findtext('staff', '1') != st:
                continue
            if n.find('grace') is not None or n.find('chord') is not None:
                continue
            dur = Fraction(int(n.findtext('duration', '0')), div)
            if n.find('rest') is not None:
                seq.append((mi, 'r', dur))
                continue
            p = n.find('pitch')
            midi = 12 * (int(p.findtext('octave')) + 1) + STEP[p.findtext('step')] + int(float(p.findtext('alter', '0')))
            seq.append((mi, midi, dur))
    return seq


def score(ref, omr, key):
    a = [key(x) for x in ref]
    b = [key(x) for x in omr]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    return sum(bl.size for bl in sm.get_matching_blocks()), sm


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ref')
    ap.add_argument('omr')
    ap.add_argument('--verbose', action='store_true')
    args = ap.parse_args()
    R = parts(strip_ns(load(args.ref)))
    O = parts(strip_ns(load(args.omr)))
    print(f'delen: referentie {len(R)}, OMR {len(O)}')
    tot = {'n': 0, 'full': 0, 'pitch': 0, 'rhythm': 0}
    for i, ref in enumerate(R):
        omr = O[i] if i < len(O) else []
        full, sm = score(ref, omr, lambda x: (x[1], x[2]))
        pitch, _ = score(ref, omr, lambda x: x[1])
        rhythm, _ = score(ref, omr, lambda x: x[2])
        n = len(ref)
        tot['n'] += n; tot['full'] += full; tot['pitch'] += pitch; tot['rhythm'] += rhythm
        print(f'stem {i + 1}: {n} noten/rusten (OMR {len(omr)}) · juist {full} ({100 * full / max(n, 1):.0f}%) · '
              f'toonhoogte {100 * pitch / max(n, 1):.0f}% · ritme {100 * rhythm / max(n, 1):.0f}%')
        if args.verbose:
            for tag, i1, i2, j1, j2 in sm.get_opcodes():
                if tag != 'equal':
                    fmt = lambda xs: ' '.join(f'{"r" if x[1] == "r" else x[1]}:{x[2]}' for x in xs)
                    print(f'   {tag:8} maat {ref[i1][0] + 1 if i1 < len(ref) else "-"}: ref [{fmt(ref[i1:i2])}]  omr [{fmt(omr[j1:j2])}]')
    n = max(tot['n'], 1)
    print(f'TOTAAL: {tot["n"]} · juist {100 * tot["full"] / n:.0f}% · toonhoogte {100 * tot["pitch"] / n:.0f}% · ritme {100 * tot["rhythm"] / n:.0f}%')


if __name__ == '__main__':
    sys.exit(main())
