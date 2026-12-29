# Horen, Lezen & Spelen: oefenapp trompet

Persoonlijke oefenapp bij *Horen, lezen & spelen, Complete uitgave trompet* (De Haske). Functionele specificatie: [SPEC.md](SPEC.md).

## Code publiek, lesmateriaal privaat

Deze repo bevat enkel de app en de tools. Het lesmateriaal is auteursrechtelijk beschermd en staat daarom **niet** in deze repo: de omgezette stukken (`.hls`), de lesgegevens, de bronfoto's en de boek-tracks. Het zit in de private repo `steemandavid/HorenLezenSpelen-content`, die gekloond wordt als map `content/` (staat in `.gitignore`):

```bash
git clone git@github.com:steemandavid/HorenLezenSpelen-app.git
cd HorenLezenSpelen-app
git clone git@github.com:steemandavid/HorenLezenSpelen-content.git content   # enkel met toegang
```

De mp3's worden door `tools/build_content.py` van de NAS gekopieerd en nooit in git gezet. Ook de online versie staat achter een login. Wie het boek niet heeft, krijgt dus enkel de app zonder inhoud.

## Structuur

```
content/                     PRIVATE repo (zie boven)
content/deel1/src/*.hls      bron per stuk (compacte notatie, één maat per regel), handmatig omgezet uit de scan
content/deel1/sync/NNN.json  synchronisatie-instellingen per track (aftellen, handmatige correcties)
content/deel1/xml/           gegenereerde MusicXML (ter controle, bv. openen in MuseScore)
tools/hls2musicxml.py        .hls -> MusicXML 4.0
tools/build_content.py       bouwt de app-content: MusicXML + JSON (noten, speelvolgorde, zinnen, tijdskaart) + kopieert mp3
tools/headpitch.py           hulp bij omzetten: toonhoogte van losse nootkoppen op een (scheve) foto
tools/notescan.py            hulp bij omzetten: zoekt alle nootkoppen van één notenbalkregel op een foto en geeft hun geschreven toonhoogte (met een plaatje met nummers)
tools/syncfit.py             DE meter voor de tijdskaarten: zoekt de afteltikken in de mp3, het begin van maat 1, het (vaste) tempo en het verloop, controleert lengte, herhalingen en melodie, en schrijft met `--write` `content/deelN/sync/NNN.json`
tools/synctight.py           laatste stap na syncfit.py: legt de tijdskaart op enkele ms op alle aanslagen van de opname (exact hele bpm, begin, aftellen)
tools/synccheck.py           meet per stuk hoeveel ms de tijdskaart van de tikken en de muziek afwijkt
tools/bpcache.py             noten uit de mp3's (basic-pitch, `tools/.venv-scan`), bewaard in `content/work/bp/` voor syncfit.py
tools/tempofind.py           zoekt tempo en begin als een track geen (gewone) afteltikken heeft
tools/audiohints.py          per stuk een lijstje noten waar de opname iets anders laat horen (hulp bij het nakijken)
tools/compare_sheets.py      bladen "BOEK boven APP" per notenbalk (`content/work/review/`), om een stuk na te kijken tegen de scan
tools/trackcheck.py          oudere controle van één stuk tegen de mp3 (toonhoogtes per noot); niet meer gebruiken met `--write`
content/deel1/lessen.json    per les: nieuwe noten, begrippen (lesintro + woordenlijst)
app/                         de app (Vite + TypeScript, Verovio voor de notatie)
app/src/main.ts              oefenscherm + tabbladen; planner.ts (weekplan-logica), today.ts (tab Vandaag), lesson.ts (tab Les), beats.ts (zichtbare tellen op de notenbalk)
app/public/sw.js             service worker (offline), manifest.webmanifest + icon-*.png (installeren)
app/.tests/                  Playwright-tests (week.mjs: weekplanner; weekdate.mjs: lesdatum van de weekplanner; offline.mjs: offline tegen `npm run preview`; phone.mjs; beats.mjs: tellen, maatnummers, aftellen; layers.mjs: articulatie en dynamiek)
app/public/content, audio    gegenereerd door build_content.py (niet met de hand bewerken)
```

## Werken

```bash
# eenmalig
python3 -m venv tools/.venv && tools/.venv/bin/pip install verovio librosa music21
(cd app && npm install)

# content bouwen (na elke wijziging in content/)
tools/.venv/bin/python tools/build_content.py deel1          # met tijdskaarten (beat-tracking, traag)
tools/.venv/bin/python tools/build_content.py deel1 --no-sync # zonder tijdskaarten (snel, laat 'Boek-track' weg)

# app starten (ook bereikbaar op tablet/gsm in het thuisnetwerk)
cd app && npm run dev      # http://<pc-ip>:5180/
```

## Online (https://www.steeman.be/trompet/)

De app staat achter een login (Apache basic auth) op de LWS-hosting van steeman.be, niet vindbaar voor zoekmachines.
De inhoud (boek en audio) is auteursrechtelijk beschermd: alleen persoonlijke accounts, nooit een open link.

- Accounts en wachtwoorden: `deploy/accounts.txt` (lokaal, niet in git). Gehashte versie: `deploy/.htpasswd`.
- Account toevoegen: `openssl passwd -apr1 '<wachtwoord>'` → regel `naam:<hash>` in `deploy/.htpasswd`, dan `tools/deploy.sh --no-audio`.
- Publiceren: `tools/build_content.py deel1` en daarna `tools/deploy.sh` (FTP-gegevens uit `~/.netrc`). `--no-audio` slaat de mp3's over.
- `deploy/htaccess` gebruikt het echte serverpad `/var/www/steeman.be/htdocs/trompet/.htpasswd` (PHP toont `/htdocs/...`, maar dat werkt niet voor Apache).
- De website-deploy (Hugo, `mirror --delete`) slaat `trompet/` over. Laat die uitzondering staan.

## Vormgeving van het oefenscherm (2026-12-15)

Gekozen door David uit 10 voorstellen (`/trompet/voorstellen/`, voorstel 11): voorstel 2 "alles op één regel" in de stijl van "Donker podium" met de donkerblauwe kopbalk.

- **Kopbalk:** icoon, tabs Vandaag/Oefenen/Les (één segmentknop), stukkenlijst (een knop, geen tekstveld: op de tablet gaat er geen toetsenbord open; met filter op status), vergrootglas voor zoeken, status van het stuk.
- **Bedieningsrij:** grote play, Boek-track en Trompet, tempo, Aftellen en Herhalen als iconen; rechts de groepjes Zin, Lagen, Weergave, Vingers (met Noten markeren) en Metronoom. Die openen als zwevend paneel, zodat de partituur niet verschuift; een blauwe stip toont dat er in een groepje iets aan staat.
- **Partituur als wit blad**, met bovenaan de maatnummering en ervoor het aftellen. De zoom wordt per stuk en schermgrootte zo gekozen dat het hele stuk op het scherm past, met alle lagen aan, maar nooit kleiner dan de normale grootte (zoom 48, smal scherm 36; wens van David 2026-12-16) (dan verspringt de notenbalk niet bij het aan- of uitzetten van een laag). Past het niet, dan scrolt de partituur **voorspellend** mee: de volgende notenbalk staat altijd al in beeld (`ScoreView.followSystem`).
- Tests: `scroll.mjs` (voorspellend scrollen op een telefoonscherm), `source.mjs` (stukkenlijst, zoeken, status, aftellen bij zinnen).

## Sync tussen toestellen en oefentijd (2026-12-15)

Zie SPEC §4.13 voor de requirements.

- `app/src/store.ts`: alle opslag loopt hierlangs; elke gesynchroniseerde sleutel krijgt een tijdstempel (`hls:sync:meta`). Statistieken (oefentijd, aantal keer, laatste beurten) staan per toestel in `hls:stats:<toestel>` en worden opgeteld. `migrate()` verhuist bij de eerste start de oude tellingen van een toestel naar zijn eigen statistieken.
- `app/src/sync.ts`: stuurt gewijzigde sleutels naar `sync.php` en neemt die van de andere toestellen over (nieuwste wint). Gegevens van vóór de sync (tijdstempel 0) worden samengevoegd in plaats van overschreven. Een stip op het icoon toont de toestand: groen gesynchroniseerd, geel bezig, grijs geen verbinding.
- `app/public/sync.php`: één JSON-bestand per account in `trompet/data/` (op de server), met een dagelijkse reservekopie (14 dagen). `deploy.sh` zet `data/.htaccess` (`Require all denied`), zodat die map niet via het web leesbaar is.
- `app/src/practice.ts`: de oefentijd. Telt de tijd tussen twee handelingen als die hoogstens 5 minuten is; scherm uit of 5 minuten niets doen = oefenen gedaan.
- Lokaal testen: `cd app && npx vite build && HLS_DEV_USER=test php -S localhost:8095 -t dist`, dan `node .tests/sync.mjs` (twee toestellen met oude gegevens). De regels van de oefenklok: `node --experimental-strip-types .tests/practice.test.ts`.

## Duetten en klapduetten (2026-12-16)

`type: duet` of `type: klapduet` in de header; na de eerste stem volgt een regel `=== stem 2` en dan de tweede stem, maat per maat (een klapduet op B4). `hls2musicxml.py` maakt er twee partijen met een akkolade van (teksten en dynamiek enkel bij stem 1), `build_content.py` zet de noten van stem 2 in `partner`. In de app: `duet.ts` (stemmen wisselen, meetikken), de speler speelt `partner` mee (`player.ts`), groepje Duet in `main.ts`. Test `app/.tests/duet.mjs` (`DUET=<id>` voor een ander stuk).

## Opdrachten uit het boek (2026-12-15)

Groepje **Opdracht** in het oefenscherm (SPEC §4.11). `app/src/exercises.ts` bevat de logica (volgorde van de quiz, keuzenamen, komma's van het boek, het kommavoorstel), `app/src/exerciseview.ts` de balk en de tekens op de partituur; `ScoreView.onExerciseTap` geeft de tikken op de partituur door. Welke opdracht het boek bij een stuk geeft, staat in de header van het `.hls`-bestand: `exercise: notennamen` of `exercise: kommas`. Test: `app/.tests/exercises.mjs`.

## Tikken, slepen, echo in de planner, klankvoorbeeld (2026-12-16)

- **Partituur:** tikken op een maat speelt af vanaf daar (`playFromMeasure` in `main.ts`), slepen over maten maakt een eigen zin (`ScoreView.onMeasureDrag`, `measureDrag`). De tik wordt bij het loslaten afgehandeld, de klik die erop volgt genegeerd. Test `app/.tests/taps.mjs` (muis en aanraakscherm).
- **Echo-oefeningen** staan in de stukkenlijst (`openEcho`), niet meer in het tabblad Les. De weekplanner maakt taken `echo` en `opdracht` (`planner.ts`, huiswerkformulier in `today.ts`). Test `app/.tests/weekex.mjs`.
- **Verloop (SPEC §4.6):** `flow.ts` (`flowJumps`, `flowBlocks`), schema `#flow` (`renderFlow` in `main.ts`), spronglabels `drawJumps` in `beats.ts`, schakelaar `layers.flow`. Test `app/.tests/flow.mjs`.
- **Aftellen 1 of 2 maten:** `opts.countInBars` (0 = zoals het boek), `bookCountIn` en `leadIn` in `player.ts` (vóór een zin: de maten ervoor, aangevuld met het aftellen van de opname als ze te kort zijn; een zin telt enkel vóór de eerste keer af, `counts()`). Test `app/.tests/countin.mjs`.
- **Trompetklank kiezen** (groepje Metronoom): `opts.voice` (`synth` of een set), `Player.loadVoice` laadt de 31 opnames van een set pas als ze gekozen wordt (ook bij Offline beschikbaar maken), `playSample` speelt een noot (lange noten herhalen het stabiele middenstuk). Een getikte noot (tab Les, `Player.preview`) gebruikt dezelfde klank via `player.voiceOf`. Test `app/.tests/voice.mjs`.
- **Echo-oefening in het oefenscherm:** is er een stuk met `type: echo` en hetzelfde tracknummer (`content/deel1/src/pNN-echo-<track>.hls`, met `"luister"`/`"jij"` als tekst en een tijdskaart), dan opent `openEcho` dat stuk met de vragen erboven (`body.echo-score`) en de noten verborgen (`#score.hidenotes`, knop Toon de noten). Zulke stukken staan niet zelf in de stukkenlijst, de weekplanner of het tabblad Les (`echoPieces` in `main.ts`). Zonder uitgeschreven noten: eigen `Audio` (`echoAudio`) met afspelen, tempo en herhalen en een schuifbalk. Tests `echoscore.mjs`, `echo.mjs`. Een echo uitschrijven: de begeleiding van de echomaten is dezelfde als die van de oproep, dus oproep min echomaat (spectrum) laat vooral de trompet over; per achtste de best passende toon uit het kader kiezen, tel en begin fitten op de aanzetten (de mediaan van de tellen drijft af), en daarna `trackcheck.py <id> --count-in N --write`.
- **Uitgeklapt bij duetten:** `unroll.ts` schrijft elke partij uit en ook `partner`. Test `app/.tests/unrollduet.mjs`.
- **Klankvoorbeeld:** `app/public/voorstellen/klank.html` met opnames in `app/public/klank/<set>/<midi>.mp3` (klinkende toonhoogte, midi 52 tot 82; uit midi-js-soundfonts, CC BY 3.0 / CC BY-SA 3.0, naamsvermelding in de pagina).

## Solo-editor (2026-12-15)

Zelf noten schrijven in de solomaten van een stuk (SPEC §4.16). `app/src/solo.ts` is de logica zonder scherm: het gegevensmodel (noten in zestienden per maat), de bewerkingen, de toonsets, de voorbeeldsolo en `applySolo`, die de solo in een kopie van het stuk (noten voor speler en lagen) en in de MusicXML (noten, rusten, voortekens, waardestrepen, overbindingen) schrijft. `app/src/soloedit.ts` is de knoppenbalk en het tikken; `ScoreView.editHit` (score.ts) zet een tik om in maat, plaats en hoogte. Opslag per stuk in `hls:solo:<stuk>` (gesynchroniseerd). Test: `app/.tests/solo.mjs` en `app/.tests/solomelody.mjs` (de voorbeeldsolo, 200 keer met een vaste toevalsreeks; beide tegen de dev-server).

## Uitgeklapt, overlappingen en demo (2026-12-15)

- **Uitgeklapt** (Weergave, SPEC §4.6): `app/src/unroll.ts` rolt stuk en MusicXML uit in speelvolgorde (een maat per element van de speelvolgorde, notenid `<id>u<k>`); `main.ts` (`buildShown`) bouwt het getoonde stuk: eerst de solo erin, dan eventueel uitrollen. Test `unroll.mjs`.
- **Overlappingen:** `ScoreView.untangle` (score.ts) schuift na het tekenen maatnummers boven vingerzettingen, komma's en voltahaken, en teksten (Fine, D.S., Coda, solo, opschriften) boven elkaar; steekt iets boven de partituur uit, dan krijgt die bovenaan ruimte. Eindtekens (Fine, D.S./D.C., naar Coda) staan met een `<offset>` tegen de maatstreep (hls2musicxml.py). Test `overlap.mjs` (alle stukken; `APP_URL=` voor de demo, `OVERLAP_ALL=1` voor twee laaginstellingen).
- **Demo** (SPEC §4.15): `demo/src/*.hls` en `demo/lessen.json` (eigen voorbeeldstuk, publiek), `tools/build_demo.sh` bouwt `app/dist-demo` (`VITE_DEMO=1`, eigen publieke map `app/.demo-public`, controle dat er niets uit het boek in zit), `app/src/demo.ts` scheidt de opslag. `tools/deploy.sh` zet hem in `/trompet/demo/` met `deploy/demo-htaccess`; `deploy/demo-welkom.html` is de 401-pagina. Lokaal: `tools/build_demo.sh` en dan `cd app && VITE_DEMO=1 npx vite preview --port 4174`, test `demo.mjs`.

## Help, naamsvermelding en licentie (2026-12-16)

- **Help-knop** rechtsboven in de kopbalk (op een gsm absoluut rechtsboven gezet, de kopbalk krijgt rechts ruimte): opent `app/src/help.ts`, een `<dialog>` met een inhoudsopgave en secties over alle schermen en functies, en onderaan "Over deze app" met naamsvermelding (David Steeman, met Claude (Opus 5.5) en Qwen3.8), licentie en de gebruikte onderdelen. Werkt de app iets anders, pas dan ook de helptekst aan. Test `help.mjs`.
- **Licentie:** de code valt onder MIT (`LICENSE`); het lesmateriaal uit het boek en de onderdelen van derden (Verovio LGPL-3.0, klanken CC BY / CC BY-SA 3.0, Flaticon-icoon) vallen daar niet onder.
- De welkomstpagina (`deploy/demo-welkom.html`, ook de 401-pagina bij Annuleren) heeft dezelfde naamsvermelding en licentie onderaan.

## Stukkenlijst, notennamen en feedback (2026-12-18)
- Stukkenlijst (SPEC §4.1): huiswerk van deze week bovenaan, rij Deel 1/2/3, rij lesnummers, enkel de les van het huidige stuk opengeklapt; zoeken en statusfilter over alle delen.
- Notennamen do re mi of c d e: Lagen > Notennamen (`solfege()` in `music.ts` volgt de instelling `hls:notation`).
- Feedback op het lesmateriaal (SPEC §4.18): `src/feedback.ts`, `public/feedback.php` (schrijft `data/feedback.jsonl` op de server). Ophalen en afvinken: `tools/feedback.py pull`, `list`, `done ID ...` (FTP via `~/.netrc`). Lokaal testen met `php -S` in een aparte map (nooit in `app/dist`, anders gaat een testbestand mee met de deploy).

## Naamsvermelding

- **Trompet-icoon** (favicon, app-icoon, kopbalk: `app/public/trompet-v2-*.png` (64, 180, 192, 512; nieuwe naam bij elke wijziging, anders houden Chrome en de service worker het oude icoon), en `voorstellen/trompet-a.png`): van [Flaticon](https://www.flaticon.com), gebruikt onder de gratis Flaticon-licentie, die een naamsvermelding vraagt. De vermelding staat hier en in `app/index.html`, niet zichtbaar in de app (keuze van David).
- De andere twee icoontjes in `voorstellen/` (`trompet-b.png`, ook van Flaticon, en `trompet-c.png`, in de stijl van Google Noto Emoji, Apache-licentie 2.0) worden enkel op de voorstellenpagina getoond.

## Het .hls-formaat

Kop met `sleutel: waarde`, dan `---`, dan één maat per regel die begint met `|`.

```
title: Voorbeeldstuk (verzonnen)
les: 19
track: 95
key: -1          # aantal kruisen (+) / mollen (-)
time: 3/4
tempo: 92        # kwartnoot per minuut (optioneel, anders uit de track)
newnotes: C#4
tones: C4 D4 E4 G4 A4   # het kader "je kunt deze tonen gebruiken" (solo-editor)
exercise: kommas      # wat het boek vraagt: notennamen (noem de notennamen) of kommas (zet zelf de komma's)
---
| rest:4 Intro
| segno |: p C4:h E4:q
| G4:q. F4:e (E4:e D4:e) tocoda
| [1 C4:h. :|
| [2 C4:h , f C#4:q ]
```

- Noot: `Toon[♯/♭]Octaaf:duur` met duur `w h q e s`, punten `.`, triool `t` (`te`). Rust: `r:q`.
- Achter de duur: `'` staccato, `>` accent, `-` tenuto, `^` fermate (ook op een rust: `r:h^`), `*` marcato (dakje), `~` overbinding, `=` waardestreep naar de volgende noot (anders per tel gegroepeerd), `!` gemarkeerde noot (met `exercise: oplossing` het antwoord, anders een dikke noot).
- Kop: `type: klapoefening` (ritme op één lijn) of `type: luisterquiz` (geen cursor), beide standaard met enkel de boek-track; `showtime: no` verbergt de maatsoort; `exercise: oplossing` geeft de optie Oplossing (SPEC §4.11, `app/src/special.ts`).
- `(` voor een noot = legatoboog begint, `)` erna = boog eindigt. `,` = ademhalingskomma.
- `p mp mf f ff pp cresc dim rit "tekst"`, `|: :|`, `[1 [2 ]`, `segno tocoda coda fine ds-al-coda ds-al-fine dc-al-coda dc-al-fine` (met `-rep` erachter, bv. `ds-al-coda-rep`: na de sprong worden herhalingen en volta's opnieuw gespeeld, "met herhaling"), `||` slotstreep, `dbl` dubbele maatstreep midden in het stuk (ook op een `rest:N`-regel), `:|x4` vier keer spelen in plaats van twee, `//` nieuwe notenbalk (boekindeling), altijd binnen een maatregel (`| // ...`): een regel die niet met `|` begint wordt genegeerd. Een volta mag meer maten beslaan; ze loopt tot `:|`, `]` of de slotstreep. Meerdere maten rust: `rest:N`, eventueel met `Intro` of een `"tekst"`. Toonsoortwissel vanaf een maat: `key:N` in die maat (ook op een `rest:N`-regel) (N = aantal kruisen, negatief voor mollen); maatsoortwissel: `time:3/4`. `rest:N "solo"` maakt N maten om zelf in te vullen (solo-editor, SPEC §4.16: in de JSON `fill: true`).
- Voortekens schrijf je zoals ze klinken in de toonsoort (`Eb4` in Es groot): het script bepaalt zelf of er een voorteken getekend moet worden. Een opmaat wordt automatisch maat 0.

## Fase 0 (proef): resultaten, 2026-12-13

Omgezet: les 19, *Melodie van Carmen* (track 94) en *Melodie van de taiga* (track 95), vanaf de foto's.

| Onderdeel | Resultaat |
|---|---|
| Omzetten vanaf foto | Werkt, maar foto's zijn scheef/gebogen en hebben potloodnotities; toonhoogtes zijn gecontroleerd met `headpitch.py` en tegen de potlood-vingerzettingen. Met de PDF-scan gaat dit sneller. Notenherkenning (Audiveris) nog niet getest: pas zinvol op de PDF. |
| Notatie (Verovio) | Geschikt: herhalingen, volta's, segno/coda, dynamiek, bogen, staccato, fermate, multirust; noot-id's blijven behouden, dus noten zijn afzonderlijk in te kleuren. |
| Speelvolgorde | Automatisch berekend en bevestigd door de audio: taiga = 2 maten aftellen + intro 4 + A + A + B + B + A + Coda (46 maten). |
| Tijdskaart track | Beat-tracking + akkoordherkenning (chroma) bevestigt de structuur; tempo taiga ♩=92, Carmen ♩=99. Rit./fermate aan het einde: 1 handmatige correctie. |
| App | Lagen (ritme op 1 lijn met telling, notennamen do-re-mi, vingerzetting moeilijke/alle, kleur voorteken/nieuw/zelf), 2 metronomen (maat: 880/1320 Hz, ritme: 2637 Hz), boek-track vertraagd zonder toonhoogteverandering, trompetklank (klinkend), zinnen + eigen zinnen, tempotrainer, voortgangskleur, speelvolgorde-balk. |

Bekende beperkingen van het prototype: trompetklank is eenvoudig (synthese, geen samples); in trompet-modus geldt een tempowijziging pas vanaf de volgende herhaling; scherm-aan (wake lock), installeren als app en offline gebruik vragen HTTPS.

## Omzetten vanaf foto's (2026-12-13)

Zonder PDF gaan de stukken vanaf foto's (liggen in de privé-repo onder `bron/fotos/`). Per stuk:

1. `tools/.venv/bin/python tools/notescan.py FOTO x0 y0 x1 y1 --out PLAATJE.png` per notenbalkregel (kader als breuk van de afbeelding, 0..1, één regel per keer). Het zoekt de nootkoppen en geeft links naar rechts de geschreven toonhoogte (zonder voortekening: C, niet Cis/Bes), met een plaatje waar de koppen genummerd zijn. Valse treffers (sleutel, potloodcijfers, titelletters) herken je aan hun plaats; holle koppen (halve/hele noten) staan als `hollow`.
2. Ritme, punten, bogen, maatstrepen en tekens lees je zelf van een vergroting. Let op: een streek omhoog rechts van een lage noot is een stam, geen maatstreep; een punt onder de noot is staccato, een punt rechts erna verlengt.
3. Schrijf het stuk als `content/deel1/src/<id>.hls`. Id met track: `NNN-slug.hls`; zonder track: `p<bladzijde>-<n>-slug.hls`. Boog: `(E4:e G4:e)` aan de noten vast, herhalingseinde `:|`, slotstreep `||`, en `coda` op de regel van de eerste codamaat.
4. Met track: `tools/.venv/bin/python tools/build_content.py deel1 --no-sync`, dan `tools/.venv-scan/bin/python tools/bpcache.py deel1`, dan `tools/.venv/bin/python -W ignore tools/syncfit.py <id> --write`, dan `tools/build_content.py deel1`. Zie "Tijdskaarten".
5. Stuk zonder track bouwt mee; in de app daarna naast de foto houden.

## Tijdskaarten (2026-12-29)

Zo zijn de tracks gemaakt, en daar steunt `tools/syncfit.py` op:

- Het aftellen is altijd hetzelfde klankmonster en duurt 2 maten min de opmaat (4/4: half half kwart kwart kwart kwart; 2/4: 4 maten; 3/4: 6 kwarten; 6/8: 12 achtsten). Maat 1 begint precies één tel na de laatste tik.
- Bijna elke track heeft een vast tempo in exact hele bpm. Dan is de tijdskaart een rechte lijn, anders volgt het script de aanzetten.
- Na een wijziging in maten, herhalingen of sprongen: eerst `build_content.py`, dan `syncfit.py ID` lezen, dan `--write`, dan weer `build_content.py`, dan `synctight.py ID --write`, nog eens bouwen, en `synccheck.py ID` (muziek en tikken binnen enkele ms; bij swing is de spreiding vanzelf groter). De build waarschuwt "LET OP: tijdskaart onvolledig" als het aantal maten niet klopt.
- Meldingen: `EINDE?` (laatste noot valt niet op het einde van de muziek: maat, intro, solo of herhaling te veel of te weinig), `HERHALING?` (de tweede keer lijkt meer op een andere plaats), `MELODIE?` (zwakke aanwijzing: veel tracks zijn enkel begeleiding), `AFTELLEN?`.
- Uitzonderingen met de hand: `--count-in N --bpm KWARTEN --m1 SECONDEN`, `--anchors "maat=seconde,..."`, `--line` (vast tempo afdwingen), `--dp` (volgen). Voorbeelden staan in het commentaar van de sync-bestanden.
- Kopregels: `equalbeat: yes` (kwart = gepunteerde kwart bij wissels 2/4 en 6/8), `tracktranspose: -2` (de track staat in een andere toonsoort dan de noten; de trompet speelt met de track mee in die van de track).
- Of het in de app echt gelijk loopt, meet `app/.tests/avsync.mjs` (`PIECES=id,id`, dev-server op 5180): de klikken en noten tegen de klok van de track. `app/src/track.ts` speelt de track als gedecodeerde buffer op de klok van de AudioContext, ook bij een ander tempo: `app/src/stretch.ts` verandert dan de snelheid zonder de toonhoogte en houdt elke aanslag op zijn plaats (test `app/.tests/stretch.mjs`, afwijking mediaan 0,2 ms). Een herhaling neemt over op het juiste sample. Het `<audio>`-element speelt enkel zolang de track nog niet gedecodeerd is.

## V1 zonder PDF (2026-12-13)

- **Tabbladen:** Vandaag (weekplan), Oefenen (partituur), Les (lesintro, woordenlijst, vingerzettingen).
- **Weekplanner:** huiswerk invoeren na de les (les, stukken, notitie van de leraar, minuten per dag), plan vrijdag tot woensdag, afvinken, gemiste dagen inhalen, stukken die nog niet gekend zijn overdragen naar de volgende week (volgens hun status, sinds 2026-12-15). Opgeslagen in de browser (`localStorage`, per toestel; synchronisatie is V2).
- **Offline:** de service worker bewaart wat geopend werd; knop "Offline beschikbaar maken" (tab Vandaag) downloadt alle stukken en tracks. Getest: offline herladen, boek-track vanaf maat 5 (Range-verzoek) speelt met cursor. Installeren: in Chrome op Android "Toevoegen aan startscherm".
- Een nieuwe versie online wordt bij het volgende openen met netwerk opgehaald (index.html en content: eerst netwerk; JS/CSS hebben een hash in de naam).
- **Zichtbare metronoom (2026-12-13):** onder elke maat de tellen 1 2 3 op de plaats waar ze vallen; de tel die klinkt licht op. Laag "Tellen" in de rij Lagen, met "met &" voor de halve tellen. Met "Ritme" aan krijgt elke noot een ring op de aanslag. Rusten lichten op zoals noten. Zie SPEC §4.4.
- **Aftellen volgt het boek (2026-12-13):** bij de boek-track is het aftellen dat van de opname (Carmen: 6 tikken "1 2 3 4 | 1 2" vóór de opmaat; taiga: 2 maten), altijd hoorbaar ook met de maattik uit. De kop toont "Tel 1 2 3 4 | 1 2" mee.
- **Lagen Articulatie en Dynamiek (2026-12-13):** bogen, staccato en verlengpunten elk in een eigen kleur (verlengpunten met ring); p, mf en f groot onder de notenbalk met een gekleurde band achter de noten. Legenda onder de partituur. Zie SPEC §4.3. Test: `app/.tests/layers.mjs`.
- **Maatnummers (2026-12-13):** boven elke maat in de partituur, "0" voor de opmaat en "i" voor intro-maten; het nummer van de maat die speelt licht op. Zelf een laag ("Maatnummers"). Vingerzetting is een laag: "Vingers: uit / Moeilijke / Alle" in de rij Lagen. Bij "met &" staan de halve tellen als "&" onder de partituur.
