#!/usr/bin/env python3
"""Read the text and layout of one scanned book page with a local vision model (Ollama), as JSON.

docs/scanplan.md, step "tekst en indeling": the lesson bar (lesson number, new notes, terms) and every
item on the page from top to bottom (title, kind, track, composer, instruction, number of staves, the
box of tones for a solo). The notes themselves come from Audiveris, not from this model.

Usage: scanlayout.py PAGE.tif OUT.json [--model qwen3.8:27b] [--width 1400] [--no-think]
(thinking on by default: 25 s instead of 12 s a page, but the kind of item is right far more often)
"""
import argparse
import base64
import io
import json
import sys
import time
import urllib.request

from PIL import Image

OLLAMA = 'http://localhost:11434/api/chat'
KINDS = ['melodie', 'duet', 'klapduet', 'klapoefening', 'echo', 'oefening', 'solo',
         'opdracht', 'puzzel', 'tekst', 'afbeelding']

SCHEMA = {
    'type': 'object',
    'properties': {
        'bladzijde': {'type': ['integer', 'null']},
        'les': {'type': ['integer', 'null']},
        'lesbalk': {
            'type': ['object', 'null'],
            'properties': {
                'nieuwe_noten': {'type': 'array', 'items': {'type': 'string'}},
                'begrippen': {'type': 'array', 'items': {
                    'type': 'object',
                    'properties': {'term': {'type': 'string'}, 'uitleg': {'type': 'string'}},
                    'required': ['term', 'uitleg']}},
            },
            'required': ['nieuwe_noten', 'begrippen'],
        },
        'items': {'type': 'array', 'items': {
            'type': 'object',
            'properties': {
                'titel': {'type': 'string'},
                'soort': {'type': 'string', 'enum': KINDS},
                'track': {'type': ['integer', 'null']},
                'componist': {'type': ['string', 'null']},
                'tempo': {'type': ['string', 'null']},
                'opdracht': {'type': ['string', 'null']},
                'notenbalken': {'type': 'integer'},
                'tonenkader': {'type': ['string', 'null']},
                'kolommen': {'type': 'boolean'},
                'voortekening': {'type': ['integer', 'null']},
                'maatsoort': {'type': ['string', 'null']},
            },
            'required': ['titel', 'soort', 'track', 'componist', 'tempo', 'opdracht',
                         'notenbalken', 'tonenkader', 'kolommen', 'voortekening', 'maatsoort'],
        }},
    },
    'required': ['bladzijde', 'les', 'lesbalk', 'items'],
}

PROMPT = """Dit is een gescande bladzijde uit een Nederlandstalig lesboek voor trompet ("Horen, lezen & spelen").
Beschrijf de bladzijde als JSON volgens het schema. Neem tekst letterlijk over zoals ze gedrukt staat.

- bladzijde: het gedrukte bladzijdenummer (onderaan), of null.
- les en lesbalk: enkel als bovenaan een gekleurde lesbalk staat met een groot lesnummer. nieuwe_noten = de
  noten die in de balk als nieuw worden aangeleerd (zoals gedrukt, bv. "es'"); begrippen = de termen met
  hun uitleg uit de balk. Anders les null en lesbalk null.
- items: ALLES op de bladzijde, van boven naar onder, in leesvolgorde. Een item begint bij een vetgedrukte
  titel (bv. "Klapduet", "Echo-oefening", "Nacht in Afrika", "Ritme rekenen").
  - soort: melodie (een stuk met noten om te spelen), duet (twee notenbalken met accolade, of "(duet)" in de
    titel), klapduet (twee ritmelijnen om te klappen), klapoefening (één ritmelijn), echo (echo-oefening:
    enkel een kader met "gebruikte tonen"), oefening (toonladder, vingergymnastiek, lip-binder, warming-up),
    solo (stuk waarin je zelf improviseert), opdracht (schrijfopdracht, ritme rekenen, raadsel met noten),
    puzzel, tekst (enkel tekst), afbeelding.
  - track: het nummer naast het cd-icoontje ("Track 85" of enkel "85"), anders null.
  - componist: naam rechts onder de titel, of herkomst ("Engels volkslied"), anders null.
  - tempo: tempo-aanduiding linksboven de eerste notenbalk (Moderato, Andante, Allegro, Swing...), anders null.
  - opdracht: de zin onder de titel (bv. "Zet zelf de komma's op de goede plaats."), anders null.
  - notenbalken: hoeveel notenbalk-regels (systemen) bij dit item horen. Een duet- of klapduet-regel met
    twee balken onder elkaar telt als 1. Een echo-kader met één kleine notenbalk telt als 1. Tekst zonder
    noten: 0.
  - tonenkader: bij een solo of echo de tonen in het kader ("je kunt deze tonen gebruiken" / "gebruikte
    tonen"), als notennamen (bv. "c' d' es' f' g'"), anders null.
  - voortekening: de voortekening na de sleutel van de eerste notenbalk: aantal kruisen (positief) of mollen
    (negatief), 0 als er geen staan; null als het item geen notenbalk heeft.
  - maatsoort: de maatsoort aan het begin (bv. "4/4", "3/4", "2/4", "6/8"; C = "4/4"), anders null.
  - kolommen: true als de notenbalken van dit item in twee kolommen naast elkaar staan (bv. A B C D).
"""


def image_b64(path, width):
    im = Image.open(path)
    im = im.convert('L')
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=88)
    return base64.b64encode(buf.getvalue()).decode()


def read_layout(path, model='qwen3.8:27b', width=1400, think=True):
    body = {
        'model': model,
        'stream': False,
        'think': think,
        'format': SCHEMA,
        'options': {'temperature': 0, 'num_ctx': 16384},
        'messages': [{'role': 'user', 'content': PROMPT, 'images': [image_b64(path, width)]}],
    }
    req = urllib.request.Request(OLLAMA, data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json'})
    t = time.time()
    with urllib.request.urlopen(req, timeout=900) as r:
        res = json.load(r)
    data = json.loads(res['message']['content'])
    data['_model'] = model
    data['_seconds'] = round(time.time() - t, 1)
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('page')
    ap.add_argument('out')
    ap.add_argument('--model', default='qwen3.8:27b')
    ap.add_argument('--width', type=int, default=1400)
    ap.add_argument('--no-think', action='store_true')
    a = ap.parse_args()
    data = read_layout(a.page, a.model, a.width, not a.no_think)
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"{a.page}: {len(data['items'])} items, {data['_seconds']} s", file=sys.stderr)


if __name__ == '__main__':
    main()
