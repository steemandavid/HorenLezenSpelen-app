# Plan: het boek inscannen en omzetten met zo weinig mogelijk betaalde tokens

Afgesproken met David op 2026-12-16. Doel: alle 3 delen (elk ongeveer 20 lessen) in de app, met de
kwaliteit van de handmatig nagekeken stukken, en zo veel mogelijk werk lokaal (gratis) op deze
machine (Ryzen 9 5950X, RTX 3090 24 GB, Ollama).

Het lesmateriaal (scans, omzettingen) blijft enkel in de private repo `content/` (CLAUDE.md, harde regels).

## Scannen (David)

- Multifunctional op het werk: **600 dpi, grijswaarden, TIFF** (PDF als TIFF niet lukt; geen zwart-wit).
- Boek plat op het glas, rug aangedrukt: een gebogen notenbalk is de grootste foutenbron.
- Op de fileshare: `/storage/fileshare/trompet-scans/deel1/`, `deel2/`, `deel3/`.

**Stand (2026-12-17):** deel 1, 2 en 3 zijn gescand en compleet (gecontroleerd op bladzijdenummer:
geen ontbrekende of dubbele bladzijden). De printer stuurde de scans als mails (.msg) met meerbladige TIFF's,
de oneven bladzijden op hun kop en per bladzijde zelf kleur of grijs gekozen. Ze staan nu als één TIFF per
bladzijde op de fileshare (600 dpi, grijs, verliesvrij zip, rechtgedraaid), met `LEESMIJ.txt` en `SHA256SUMS`:
`deel1/` = kaft-voor, kaft-voor-binnen, p001 tot p060; `deel2/` = p061 (titelblad deel 2) tot p114; `deel3/` = p115 (titelblad deel 3) tot p172 (deel 3 helemaal in grijs). De achterkant van de kaft is niet gescand (geen lesmateriaal).
De bladzijdenummers lopen in de complete uitgave **door** over de delen (deel 2 begint op blz. 61); lessen
beginnen per deel opnieuw bij 1. Inhoud nog niet verwerkt (gebeurt met het lokale model).

**Probleem gevonden (2026-12-17):** het boek is breder dan A4 (ongeveer 23 cm) en is als A4 gescand. Aan de
kant van de rug valt daardoor 1,5 tot 2 cm weg: op de oneven bladzijden links (een derde van de solsleutel,
"Tra" van "Track", labels A/C, op blz. 51 de hele sleutel), op de even bladzijden rechts (bv. "D.C. al Fi" op
blz. 42: herhalingstekens, volta's, Fine en D.C. aan het eind van een regel kunnen wegvallen). Voorstel:
opnieuw scannen met een groter papierformaat (B4, A3 of automatisch formaat), verder dezelfde instellingen.

**Testscan op A3 (2026-12-17, blz. 1 tot 12): goed.** De rugkant staat er volledig op (hele solsleutel,
"Track", slotstrepen), boven en onder minstens 4 mm marge. Elk beeld is A3 liggend met de bladzijde in één
helft; `tools/scanimport.py` knipt ze eruit. Zo het hele boek opnieuw scannen.

**Deel 1 opnieuw gescand op A3 (2026-12-17): compleet.** Blz. 13 tot 60 uit 8 mails, blz. 1 tot 12 uit de
testscan; alle 60 met het oog nagekeken (nummer, rechtop, niets tegen de rand van het scanvlak behalve
handschrift in de marge). Staan nu in `deel1/` (kleur waar de printer kleur koos); de oude A4-scans in
`oud-a4/deel1/`.

**Deel 2 opnieuw gescand op A3 (2026-12-17): compleet.** 14 mails in twee mappen (100 beelden, waarvan 12
de testscan van deel 1): blz. 61 tot 114, 34 bladzijden twee keer gescand. `scanimport.py` leest nu
meerdere mappen en submappen, slaat dezelfde bijlage maar één keer mee en kiest bij een dubbele bladzijde
de beste scan (niets binnen 2 mm van de rand van het scanvlak, dan het kleinste drukvlak = het rechtst);
de keuze staat in `deel2/import.json`. Alle 54 met het oog nagekeken.

**Deel 3 opnieuw gescand op A3 (2026-12-17): compleet.** Blz. 115 tot 172 uit 8 mails, alle 58 met het oog
nagekeken. In twee mails las het model maar 2 of 3 van de 7 nummers; de reeks geldt nu zodra 2 gelezen
nummers passen en meer passen dan tegenspreken. **Het hele boek staat nu op A3-scans**; de oude A4-scans in
`oud-a4/` mogen weg.

**Gedetailleerde controle van alle 172 A3-scans (2026-12-17):** scheefstand (bladzijden met muziek hooguit
0,3°; de uitschieters zijn foto's en schuine boekomslagen), scherpte (de minst scherpe zijn foto- en
puzzelbladzijden), verticale strepen van vuil glas (geen: wat gevonden werd zijn puzzelroosters, foto's en
scheidingslijnen), donkere randen (geen), afmetingen (afwijkingen = korte bladzijden of handschrift in de
marge), en de 41 bladzijden in grijs (geen pennotities op de noten). Keten op blz. 42 tot 51 (A3):
**94,8% juiste noten (gewogen), tegen 93,3% op A4**; Nacht in Afrika 83 naar 93%, Klapduet 49 92 naar 100%,
Bela Bimba 96 naar 100%, La Danza en Rock & Roll naar 100 en 98%. De overblijvende fouten (Michael 81%,
Power Zone 78%, Hittegolf 82% met een fout in de referentie) liggen aan Audiveris, niet aan de scan.
Gevonden en verbeterd: een titel in holle letter (Melodie van de taiga) werd met losse tekens uit de
notenbalk erboven tot één hoge regel samengevoegd, waardoor Carmen te vroeg stopte (50%); te hoge
"woorden" vallen nu weg en alleen woorden van gelijke hoogte vormen een regel.

### Inlezen van de mails: `tools/scanimport.py`

```
tools/.venv/bin/python tools/scanimport.py MAP [MAP ...] UITVOERMAP --range 1-60 [--dry-run]
```

Haalt de TIFF's uit elke `.msg` (en elke losse `ZAV-*.tif`), knipt de bedrukte bladzijde uit het beeld,
draait ze rechtop en leest het bladzijdenummer: van de laatste tekstregel onderaan wordt het buitenste woord
(even links, oneven rechts) gelezen door `qwen3.8:27b`, in beide richtingen; de richting met een passend
nummer wint. Daarna de reeks: één TIFF is één doorgang van de documentinvoer, dus de nummers lopen per 2
op of af en de bladzijden liggen allemaal even; een nummer dat niet in die reeks past (17 gelezen als 33,
36 als 3) wordt verbeterd en het beeld gedraaid zoals de reeks ("nakijken" in `import.json`; deel 1: 5 van 48,
alle 5 juist verbeterd). Tesseract las de losse cijfers slecht (6 van 12), het model 10 van 12; de 2 zonder nummer
(titelblad, colofon) krijgen het hunne uit de buren in de scanvolgorde (dubbelzijdig: telkens 2 verder) en
staan als "nakijken" in `import.json`. Schrijft `pNNN.tif` (600 dpi, verliesvrij, kleur blijft kleur voor het
penfilter) en meldt ontbrekende en dubbele bladzijden. Wist niets: de mails blijven staan. 12 bladzijden: 17 s.

## Werkwijze per bladzijde

| Stap | Wat | Hulpmiddel | Kost |
|---|---|---|---|
| 1 | Noten: MusicXML uit de scan | Audiveris 5.11 (`tools/omr.sh`), met Tesseract nld+eng voor de woorden in de partituur | gratis |
| 2 | MusicXML naar `.hls` | nog te schrijven: `tools/musicxml2hls.py` | gratis |
| 3 | Tekst en indeling: titel, track, componist, opdracht, soort oefening (duet, echo, klapduet...), tonenkader, lesvakken (nieuwe noten, begrippen) | lokaal beeldmodel via Ollama: `qwen3.8:27b` | gratis |
| 4 | Automatische controles: maatlengtes, opmaat/slotmaat, volta's en herhalingen, enkel geleerde noten, vergelijking met de cd-track (`tools/trackcheck.py`, aangevuld met basic-pitch in `tools/.venv-scan`) | scripts | gratis |
| 5 | Controle door Claude: per stuk de scan naast de weergave van de omzetting, enkel de verschillen terug | Claude | betaald |
| 6 | Nakijken in de app | David | |

**Stap 5, gekozen door David:** eerst **B** (elke bladzijde één keer door Claude) voor de eerste lessen,
om te meten hoeveel fouten stappen 1 tot 4 laten liggen. Mist de automatische controle bijna niets,
dan over naar **A** (enkel stukken met een gemarkeerde fout plus een steekproef van 1 op 10).
Schatting voor 3 delen: B ongeveer 0,4 tot 0,5 miljoen tokens, A ongeveer 0,1 tot 0,2 miljoen.

**Meting met B op les 1 en 2 (2026-12-17):** van 18 stukken moesten er ongeveer 12 verbeterd worden. De
automatische controle meldde de lege maten (hele noten op een hulplijn, kleine noten) en de verkeerde
maatlengtes (oefeningen in kolommen, ritmes op één lijn), maar niet: valse tekens die Audiveris verzint (ff,
accent, staccato), één verkeerde noot, en tracknummers die qwen verzint waar het boek er geen drukt.

**Beslissingen van David (2026-12-17), om betaalde tokens te sparen:**
- Twijfelgevallen eerst laten bevestigen door het lokale model (qwen): dynamiek en articulatie die Audiveris
  vindt, en of er naast een cd-icoon echt een tracknummer staat.
- De beeldcontrole per stuk (stap 5) doet een goedkoper model (Sonnet, als subagent), niet Opus; Opus
  enkel om samen te vatten en te beslissen. Moeilijke onderdelen blijven bij Claude, niet bij David.
- De lokale modellen mogen draaien wanneer het uitkomt (ook overdag, lange runs).
- Luister- en klapopdrachten wel omzetten (Luisterquiz, Kleur de klap): zie SPEC §4.11.

## Meten: de testset

De 17 nagekeken stukken van les 16 tot 20 (`content/deel1/xml/`) zijn de referentie.
`tools/omrcompare.py REF.musicxml OMR.mxl [--verbose]` telt per stem hoeveel noten juist zijn
(toonhoogte en duur), en toont de verschillen per maat. Zodra de scans van les 16 tot 20 er zijn:
alle 17 stukken door de hele keten en de cijfers per stap in deze tabel.

### Eerste metingen (2026-12-16, op een gsm-foto, niet op een scan)

| Test | Resultaat |
|---|---|
| Audiveris, Swingmars (duet, blz. 51), foto rechtop uitgesneden | 75 van de 76 gelezen noten juist (één mol gemist); de laatste 3 maten van de tweede regel niet gevonden (gebogen en in de schaduw op de foto). Titel en componist gelezen. Totaal 82% van de referentie. Ongeveer 10 s. |
| `qwen3.8:27b`, noten van Swingmars maat 1-4 | ritme 16/16, toonhoogte 11/16 (fouten bij lage noten met hulplijnen): niet geschikt voor de noten zelf |
| `qwen3.8:27b`, tekst en indeling van blz. 51 | titels, track, componist, opdracht, maatsoort, voortekening, herhalingen, volta's juist; aantal regels fout geteld. 60 s |
| `qwen3.6:35b-a3b`, idem | iets beter bij het tellen van regels, maar 226 s (past niet helemaal in de 24 GB) en een onvolledig tonenkader |

### Eerste meting op de scans (2026-12-17, Audiveris, blz. 42 tot 51, 20 s per bladzijde)

Audiveris weigert beelden boven 20 megapixel; `omr.sh` verkleint een 600 dpi-scan daarom zelf naar 400 dpi.
Per nagekeken stuk (`omrcompare.py`, de hele bladzijde tegen het stuk; echo's staan niet als noten in het boek):

| Stuk | juist | Stuk | juist |
|---|---|---|---|
| English Country Gardens | 100% | Oefening/Toonladder blz. 42 | 94%, 100% |
| Hittegolf | 82% (toonhoogte) | Café Cappuccino | 98% |
| Tussen de Wolga en de Lena | 96% | Het mannetje met de posthoorn | 100% |
| Vliegeren | 95% | Oefening/Toonladder blz. 46 | 100%, 100% |
| Melodie van Carmen | 98% | Melodie van de taiga | 94% |
| Let's Go! (duet) | 87% | Bela Bimba | 86% (ritme) |
| Power Zone | 75% | La Danza In-Con-Tra | 98% |
| Nacht in Afrika, Michael Row the Boat, The Rock & The Roll | 14 tot 27% | Klapduet blz. 49 | ritme 92% |

De drie lage cijfers zijn geen leesfouten maar een indelingsprobleem: op die bladzijden staat ook een klapduet
(twee notenbalken), en Audiveris maakt dan van de hele bladzijde een stuk met twee stemmen. Het opsplitsen
per stuk (systemen toewijzen aan titels) moet dat oplossen. Bij een klapduet telt enkel het ritme.

**Per stuk uitknippen helpt (2026-12-17):** *Nacht in Afrika* van blz. 43 apart door Audiveris: 83% juist
(was 20% als deel van de hele bladzijde); de fouten zitten rond potloodcirkels. Tekst en indeling met
`tools/scanlayout.py` (`qwen3.8:27b`, JSON-schema): met `--think` 25 s per bladzijde en de soort juist; het
aantal notenbalken is niet betrouwbaar (een klapduet telt als 2), dus de grenzen komen uit de beeldanalyse.

Besluit voorlopig: **Audiveris voor de noten, `qwen3.8:27b` voor tekst en indeling**. Niets extra te
downloaden. Ollama laadt het model dat het script vraagt en ontlaadt het na 5 minuten
(`OLLAMA_KEEP_ALIVE=5m` in `/etc/systemd/system/ollama.service.d/keepalive.conf`, was permanent).

## De keten (gebouwd 2026-12-17)

```
tools/.venv/bin/python tools/scanpipe.py deel1 [--pages 42-51] [--steps clean,layout,crop,omr,convert,report] [--force]
                                          [--scans MAP] [--work MAP]   (bv. voor een test buiten de fileshare)
```

Werkbestanden per bladzijde in `content/work/<deel>/pNNN/` (niet in git); elke stap bewaart zijn resultaat
en wordt overgeslagen als dat er al is, dus een nachtrun kan stoppen en hervatten. Het verslag:
`content/work/<deel>/verslag.html` (per stuk de uitsnede naast de weergave van het voorstel, de meldingen,
en de score tegen een nagekeken omzetting als die er is). Niets gaat vanzelf naar `content/<deel>/src`.

| Stap | Wat |
|---|---|
| clean | potlood (lichter dan grijswaarde 150) en gekleurde pen (bij een kleurenscan) weg |
| layout | `tools/scanlayout.py`: `qwen3.8:27b` met denken, ongeveer 35 s per bladzijde: lesbalk, items, soort, track, voortekening, maatsoort... |
| crop | titels met Tesseract (`--psm 11`, losse tekst; de standaardindeling slaat titels tussen notenbalken over), notenbalken uit het beeld; elk stuk apart uitgeknipt op 400 dpi. Ontbreekt een titel, dan stopt het stuk erboven na het aantal notenbalken uit de indeling. Een klapduet krijgt rond elke ritmelijn een getekende notenbalk van 5 lijnen, zodat Audiveris het ritme leest. |
| omr | Audiveris op alle nieuwe uitsneden in één run |
| convert | `tools/musicxml2hls.py`: voortekens opnieuw afgeleid uit de getekende kruisen/mollen en de voortekening (ontbreekt die in de OMR, dan die uit de indeling); kop uit de indeling (titel, les, track, bladzijde, componist, tempo, nieuwe noten, tonenkader, opdracht). Controles: maatlengtes, voortekening en maatsoort OMR tegen indeling, bereik, aantal stemmen. |
| confirm | het lokale model (`qwen3.8:27b`) bekijkt elke uitsnede: tracknummer naast het cd-icoon, welke dynamiek- en articulatietekens er echt staan. Wat het niet ziet, gaat eruit; een ander tracknummer wordt een melding (`<id>.confirm.json`, ongeveer 45 s per stuk). Getest op blz. 9 en 43: de verzonnen ff, accent en staccato van Let's Rock, Doc! verdwijnen, de echte mf blijft. |
| report | weergave met Verovio (`tools/scanrender.mjs`) en het verslag |

`musicxml2hls.py` is getest door alle 24 nagekeken stukken heen en terug om te zetten: 100% dezelfde noten.

### Resultaat op de huidige scans (blz. 42 tot 51, 2026-12-17)

Tegen de nagekeken stukken (juiste noten, toonhoogte en duur): English Country Gardens, Het mannetje met de
posthoorn, Toonladder blz. 46, Melodie van Carmen 100%; Swingmars 99%; Café Cappuccino, La Danza 98%;
Tussen de Wolga en de Lena, Oefening blz. 46, Bela Bimba, The Rock & The Roll 96%; Vliegeren 95%;
Let's Go! 94%; Toonladder blz. 42, Klapduet blz. 49, Melodie van de taiga 92 à 93%; Oefening blz. 42 88%;
Nacht in Afrika 83%, Michael Row the Boat 81% (oneven bladzijden: sleutel en voortekening afgesneden);
Hittegolf 82% en Power Zone 73% (zie hieronder). Gemiddeld ongeveer 93%; 10 bladzijden in 9,5 minuten.

- **Hittegolf:** de verschillen zijn fouten in de nagekeken versie, niet in de scan: maat 2 is sol-la
  (halve noot), maat 4, 8 en 12 een gepunteerde halve re4 (nu re5 in `083-hittegolf.hls`). Aan David voorgelegd.
- **Power Zone:** de 15 maten solo (`rest:15 "solo"`) staan niet als rust in het boek; verder één maat.
- Op de oneven bladzijden vindt Audiveris door de afgesneden rand vaak geen voortekening en maatsoort; de
  indeling vangt dat op, maar met de nieuwe scans moet dat verdwijnen.
- qwen leest de voortekening soms fout (English Country Gardens: 1 mol in plaats van 2); bij onenigheid
  geldt Audiveris, met een melding.

## Geïnstalleerd (2026-12-16)

- Audiveris 5.11.0 (`/opt/audiveris`, .deb van GitHub), Tesseract-taaldata eng en nld (volledige versie,
  nodig voor Audiveris) in `tools/.tessdata/` (niet in git).
- basic-pitch 0.4 met ONNX in `tools/.venv-scan/` (niet in git; zonder TensorFlow, `setuptools<81`).

## Drie delen in de app (2026-12-16)

Lessen en tracks nummeren per deel opnieuw; de bladzijden lopen door (deel 2 begint op blz. 61, zie Stand). Vóór het eerste stuk van deel 2 in de app komt het
deel mee in de id van een stuk (anders botst bv. track 95 van deel 1 met track 95 van deel 2, ook in de
opgeslagen gegevens en de weekplanner). De stukkenlijst blijft voorlopig zoals ze is; pas aanpassen als ze
met het nieuwe materiaal onhandig blijkt (voorstel en details in SPEC §4.1).

### Proefrun op de A3-testscan (blz. 1 tot 12, 2026-12-17)

Hele keten (scanimport, dan scanpipe) in een aparte map: 12 bladzijden in 11 minuten (indeling 25 tot 80 s per
bladzijde, de rest Audiveris); het hele boek dus ongeveer 2,5 tot 3 uur. Geen nagekeken omzetting om tegen
te meten (les 1 tot 3); met het oog vergeleken:
- Schaatsenrijden: alle noten juist. Op vakantie: één hele noot (do4, hulplijn) gemist. Audiveris mist vaker
  **hele noten op een hulplijn** (ook in Open de brug); nieuwe controle "lege maten" meldt die maten.
- **Kleine noten** (de solo in Samen en alleen) leest Audiveris niet: ook gemeld als lege maten.
- Nog zwak: oefeningen in kolommen naast elkaar (Vingergymnastiek A tot F), ritmes op één lijn (Kleur de klap,
  Ritme-klapoefening), afbeeldingen van vingerzettingen (Noot voor noot op blz. 6). Die gaan naar controle B.
- Verbeterd na de run: een hele rustmaat telt als volle maat (gaf valse maatlengtemeldingen); geen melding
  meer voor "geen voortekening" of voor ontbrekende titels van tekst en afbeeldingen.

## Volgende stappen

1. Scans van deel 1, 2 en 3: binnen en compleet (2026-12-17).
2. Keten en `tools/musicxml2hls.py`: gebouwd en getest op blz. 42 tot 51 (2026-12-17).
3. Testscan op A3 goedgekeurd en proef gedraaid (2026-12-17). David scant het hele boek opnieuw; dan `scanimport.py` per deel (controle op volledigheid), oude scans vervangen, metingen op blz. 42 tot 51 herhalen, dan deel 1 's nachts.
4. Les 1 tot 15 en de rest van les 18 omzetten, met controle B.
