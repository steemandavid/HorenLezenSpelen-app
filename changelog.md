# Changelog: HorenLezenSpelen-app

## 2026-12-29 (20): synchronisatie tot op enkele milliseconden

### Wat (vraag van David: de synchronisatie moet heel strak zijn)
- **Tijdskaarten fijner:** de tracks blijken op exact hele bpm te lopen; de kaarten liepen 0,02 % achter (12 ms per minuut). `tools/synctight.py` legt tempo, begin en aftellen op alle aanslagen van de opname. Mediane afwijking over alle stukken: muziek van 8,6 naar 1,0 ms, afteltikken van 4,9 naar 0,0 ms (`tools/synccheck.py`).
- **Trager of sneller spelen:** de browser verschoof de track daarbij 5 tot 45 ms. De app verandert het tempo nu zelf (`stretch.ts`), op dezelfde klok als de metronoom en de trompet, met elke aanslag op zijn plaats (mediaan 0,2 ms).
- **Zin herhalen:** de herhaling begint precies op de tel, met de track en met de trompet; vroeger viel er telkens een gaatje.

### Door David na te kijken
- Klinkt de track goed aan 50 tot 80 %? De klank is met metingen vergeleken, niet beluisterd.
- In sommige opnames is de muziek zelf niet strak: de afteltikken van enkele tracks van deel 2 (o.a. Donna Donna) schommelen ongeveer 10 ms, en bij swing en blues speelt de begeleiding met opzet naast de tel.

### Nog open
- Aan 60 % halen Donna Donna (12 ms) en het Menuet van deel 3 (7 ms) de testgrens van 6 ms in `.tests/avsync.mjs` niet; aan 80 en 100 % wel. Bij Donna Donna rekt het schommelen van de tikken mee uit; bij het Menuet is de oorzaak niet uitgezocht.
- Grootste afwijking van de muziek in `synccheck.py`: Colero 21 ms, De stoomwals 17, Second-hand Blues 16, Te Deum 15, Blues at last 12. Of dat speelwijze is of een meetfout, is niet uitgezocht.
- `syncfit.py` rondt nu ook af op exact hele bpm (was maal 0,9998); er zijn geen kaarten mee herschreven.
- Let op: `syncfit.py` zonder extra opties stelt voor `d3-031` een foute kaart voor (tot 2,6 s ernaast, ook met de oude factor). De bewaarde kaart is goed (muziek +0,6 ms); niet klakkeloos `--write` gebruiken.

### Tests
Nieuw: `.tests/stretch.mjs`. `avsync.mjs` meet nu ook andere tempo's (`TEMPOS=1,0.8,0.6`) en de naad bij het herhalen. Geslaagd: countin, beats, source, duet, unroll, echoscore, phone, taps, voice, layers, carry, week. Niet opnieuw gedraaid: `offline.mjs`.

## 2026-12-29 (19): volledige review van alle oefeningen: partituren, synchronisatie, aftellen

### Aanleiding
David meldde bij Donna Donna, Tjap-tjoi en Scarborough Fair dat het aftellen niet klopte, en vermoedde een algemeen probleem. Dat klopte: het zat in de meting, niet in die drie stukken.

### Oorzaken en oplossing
- **Aftellen en begin van maat 1.** Het vorige meetscript gokte het aantal afteltikken en gaf lege intromaten allemaal dezelfde starttijd. Nieuw script `tools/syncfit.py` zoekt de echte afteltikken in de opname en rekent van daaruit; het controleert ook of het einde, de herhalingen en de melodie passen. De tijdskaarten van zowat alle stukken met een track zijn daarmee opnieuw gemaakt (README "Tijdskaarten").
- **Tempo van de trompet zonder track.** In 6/8, 3/8 en 7/8 speelde ze twee keer te snel en in 2/2 twee keer te traag. Verbeterd; ze volgt nu ook tempowissels.
- **Track, klikken en trompet samen.** De track startte telkens 5 tot 30 ms naast de klikken. Aan 100 % tempo loopt hij nu op dezelfde klok (gemeten: hoogstens 3 ms verschil).
- **Partituren.** Alle lessen van deel 1, 2 en 3 zijn balk voor balk naast de scan gelegd. Verbeterd: verkeerde noten en voortekeningen, vergeten intro's en solomaten, volta's en sprongen, bogen, articulatie, dynamiek. Voorbeelden: Wilde Havanna (2 mollen te veel), Vliegeren (1 mol te weinig), Tango amoroso, Michael row the boat, Let's go, Black Diamond (solo 1 maat in plaats van 8), Kerry Dance (intro ontbrak), Jive at five.
- **Tracks bij het verkeerde stuk.** Track 83 (deel 1) en track 60 (deel 2) horen bij een echo-oefening, niet bij Hittegolf en De plaaggeest. Die echo's staan nu in de app.
- **Ontbrekende stukken toegevoegd**, onder andere de extra ritme-oefeningen van blz. 54, Happy Bicycle, Duettissimo, drie klapduetten en Welke kleur mineur?. Aria en menuet (deel 3) is gesplitst: het boek heeft er twee tracks voor.
- **Notatie:** marcato (dakje), dubbele maatstreep, "4x" herhalen, fermate op een rust, het cijfer 3 bij triolen, kruis of mol per octaaf, toonsoortwissel op een rustmaat.

### Door David na te kijken
- Morgenstimmung (deel 1, blz. 19): het boek drukt er dezelfde noten als bij Ribeira vai cheia, terwijl track 39 de echte Morgenstimmung laat horen. Waarschijnlijk een drukfout. De noten staan zoals in het boek; de track is van het stuk losgemaakt, want samen klinkt dat vals.
- Fata morgana (deel 2): het boek vraagt met de mp3 op sol te beginnen. De noten staan zoals gedrukt (la); speelt de trompet met de track mee, dan klinkt ze een toon lager.
- Solomaten waarvan het boek geen aantal drukt, afgeleid uit de lengte van de opname: Tel en bel (11), Power Zone (15), Sprookje uit Ierland (15), Snowboard (14), Black Diamond.
- Beluisteren, want met de hand of met een volgend tempo gezet: Melodie uit Hongarije (accelerando), The Breeze, Kerry Dance, Menuet (deel 3), Pa-ta-te-ke, Twee keer drie is negen, Herfsttijd (deel 2).
- Sweet Love Song en Second-hand Blues: na de laatste geschreven maat speelt de opname nog even door (slotakkoord).
- Niet omgezet: puzzels en "schrijf zelf"-opdrachten (Afmaakliedje, De verdwenen maatstrepen, Skilift, luisterquizzen, akkoordenschema's).

## 2026-12-18 (18): stukkenlijst voor drie delen, do re mi of c d e, feedback op het lesmateriaal

### Wat
- Stukkenlijst (SPEC §4.1, het voorstel uitgevoerd): huiswerk van deze week bovenaan, rij Deel 1 / Deel 2 / Deel 3 (standaard het deel van het huidige stuk), rij lesnummers, enkel de les van het huidige stuk opengeklapt (andere lessen als kop met het aantal stukken en hoeveel er gekend zijn). Zoeken en een statusfilter werken over alle delen, met "D2 · les 14" bij elk stuk.
- Notennamen kiesbaar: Lagen > Notennamen, "do re mi" of "c d e". Geldt in de hele app (partituur, tab Les, quiz, solo-editor) en volgt je account op al je toestellen.
- Na Davids kijk: de keuze do re mi / c d e staat onderaan in Lagen; de knop "Fout in dit stuk melden" heeft donkere tekst.
- Feedback op het lesmateriaal (SPEC §4.18): knop Feedback in het tabblad Les, "!" naast elk stuk, en "Fout in dit stuk melden" in het statusvenster van het oefenscherm. Kant-en-klare opmerkingen, maat of maten, toelichting. Bewaard op de server in `data/feedback.jsonl`; ophalen en afvinken met `tools/feedback.py`.

### Door David na te kijken
- Is de lijst handig op de tablet (rijen met delen en lessen, openklappen)?
- Ontbreekt er een voorgekauwde opmerking?
- c d e: kruisen en mollen staan als c♯, b♭ (niet cis, bes). Liever de Nederlandse lettervorm?

## 2026-12-17 (17): deel 3 les 1 tot 20 omgezet; hele boek in de app

### Wat
- Deel 3 (blz. 116 tot 157, les 1 tot 20): 96 stukken, met tijdskaarten waar het boek een track heeft (keten, bevestiging door qwen, controle per les door een Sonnet-subagent). Blz. 146 en 147 zijn puzzels, vanaf blz. 158 antwoorden en bijlagen: niet omgezet.
- Nieuw in het .hls-formaat: `key:N` (toonsoortwissel vanaf een maat) en `time:N/M` (maatsoortwissel, ook op een rustregel). Gebruikt bij o.a. Toonsoort-wisseltruc, Strange Fellow, Drie en twee, Twee keer drie is negen, Aria & menuet, Pa-ta-te-ke, De eenwieler, Rock Groove, Rondo, Menuet (trio).
- Partituur: maatnummers die elkaar zouden bedekken (heel smalle lege maten na elkaar) blijven verborgen; grote dynamiektekens schuiven opzij voor een sprongnummer.

### Door David na te kijken
- Echo-oefeningen: maatsoort en opmaat zijn overal een schatting (tracks 29, 32, 37, 42, 47, 58).
- Solo's: lengte en toonkader (Samba Royale, Met z'n drieen, Sweet Love Song, Bebop Tune, Ach, zo; bij twee kaders staat de unie in `tones:`). Het sterretje boven de laatste solomaat is niet overgenomen.
- Marcato (^) staat overal als accent; haarspelden als cresc/dim; "1e x f, 2e x p" enkel als tekst.
- Tijdskaarten met de hand gezet (te beluisteren): Kerry Dance (fermate, D.C.), Aria & menuet (Lento/Allegro), The Breeze (tempowissel), Bebop Tune (swing), Pa-ta-te-ke, Van de Balkan, Twee keer drie is negen, De eenwieler.
- Pa-ta-te-ke (6/8 en 2/4 met kwart = gepunte kwart): met de track klopt het, met de gegenereerde trompet duurt een 6/8-maat te lang.
- Rockin' Willy: de eerste maat (achtste + halve rust) weggelaten, de track telt 4 maten rust.
- Fine midden in een maat (The Hundred Pipers) is gesplitst zoals in deel 1 en 2.

## 2026-12-17 (16): deel 1 les 3 tot 15 omgezet

### Wat
- Deel 1, les 3 tot 15 (blz. 12 tot 39; blz. 28-29 en 40-41 zijn puzzels): keten, qwen-bevestiging, Sonnet-controle per les, tijdskaarten. Deel 1 heeft nu 138 stukken; lesbalken van les 3 tot 15 in `lessen.json` (les 1, 2 en 16 tot 20 behouden).
- Morgenstimmung (track 39): het aftellen is trager dan de melodie; tijdskaart met vast tempo.
- Vingergymnastiek en Toonladderfiguren (blz. 12, 24): per kolom of regel een eigen oefening (andere voortekening per regel).

### Door David na te kijken
- Echo-oefeningen: maatsoort en opmaat zijn een schatting.
- Solo-lengtes: Space Curl 8, Just Play It! 8, Sprookje uit Ierland 16 maten.
- Hopeless Love (track 47): tempo 181 bpm met herhaling (het aftellen past daarbij).
- Gedrukte komma's tussen haakjes staan als gewone komma's (Eén, twee, drie!, Herfstliedje, Op het wad).
- "De drummer van de band!" (4x): staat met een gewone herhaling.

## 2026-12-17 (15): deel 2 les 12 tot 20 omgezet; deel 2 volledig (107 stukken)

### Wat
- Deel 2, les 12 tot 20 (blz. 86 tot 103), zelfde werkwijze (keten, qwen, Sonnet-controle per les). Deel 2 staat nu volledig in de app: 20 lessen, 107 stukken, lesbalken en echo-oefeningen. Les 12 tot 14 werden door een limiet onderbroken en daarna afgemaakt.
- `hls2musicxml.py`: `|:` op een regel met `rest:N` tekent nu de herhalingsstreep (Black Diamond).
- Second-hand Blues: intro 4 maten zoals het boek, tijdskaart met vast tempo, aftellen met de hand (8 tellen).

### Door David na te kijken
- Black Diamond (track 71): geen tijdskaart; de track (153 s, enkel begeleiding) is korter dan de speelvolgorde met D.S.; welke vorm speelt de opname?
- Echo van blz. 96 (les 17): het cd-icoon heeft geen nummer en tracks 60 tot 63 zijn bezet; niet opgenomen.
- Solo's: Snowboard 17 maten (afgeleid uit de track), Black Diamond 2 maten; twee toonkaders samengevoegd tot één (Snowboard, Black Diamond).
- Kippenvel: fermates op rusten kan het formaat niet; Halleluya: aftellen en einde van de tijdskaart; Sehnsucht nach dem Frühling: einde van de tijdskaart.
- Echo-oefeningen: maatsoort en opmaat zijn overal een schatting.

## 2026-12-17 (14): deel 2 les 1 tot 11 omgezet (keten + qwen + Sonnet-controle)

### Wat
- Deel 2, les 1 tot 11 (blz. 62 tot 85, blz. 82 en 83 zijn puzzels): de keten, daarna bevestigt qwen dynamiek, articulatie en tracknummer, daarna kijkt per les een Sonnet-subagent elk stuk na tegen de scan, verbetert het en maakt de tijdskaart. Steekproef door Claude (Opus) op Donna, Donna: klopt, enkel "Andante" ontbrak. Lesbalken in `content/deel2/lessen.json`. Lesnummers volgen de bladzijde (het taalmodel las ze vaak fout).
- `trackcheck.py`: maatstarten in tellen van de maatsoort (fout bij 2/2), deel ook uit een relatief pad, nieuwe optie `--period` om het tempo vast te zetten (6/8-tracks met een achtste als tel).
- Sprongen "met herhaling" (`ds-al-coda-rep` enz.): na de sprong worden herhalingen en volta's opnieuw gespeeld (Summer Games, track 35).
- Spronglabels ontwijken ook komma's; teksten boven de notenbalk schuiven ook weg van de spronglabels (overlappingen in De alpinisten en Hij blies de Cis).

### Door David na te kijken
- Echo-oefeningen van deel 2: tonen uit het kader, maar maatsoort en opmaat zijn een gok.
- Fine midden in een maat (Marslanding, Het zwanenmeer, Irish Washerwoman): de maat is in tweeën gesplitst, de maatnummers verschuiven daarna met 1.
- Aftellen en tijdskaart: De roze olifant (track 25), Hij blies de Cis (32), Buffel-shuffle (37), Summer Games (35, de track lijkt enkel begeleiding).
- Solo-lengtes uit de tracklengte afgeleid: Intercity (11 maten), Buffel-shuffle (8), Summer Games (14).
- Haarspelden staan als `cresc`/`dim`; "1e x f, 2e x p" (De alpinisten) is enkel tekst.

## 2026-12-17 (13): meerdere delen in de app; qwen-controle in de keten; deel 2 door de keten

### Wat
- App laadt alle delen (`content/delen.json`, gemaakt door `build_content.py`); deel 2 en 3: id met `d2-`/`d3-`, eigen mappen voor inhoud en tracks; les en track intern met het deel in de honderdtallen (`app/src/deel.ts`), weergave "D2 · les 3"; zoeken op tracknummer zoals in het boek; weekplanner springt van de laatste les van een deel naar de eerste van het volgende (SPEC §4.1). Getest met een tijdelijk deel 2 (daarna weggehaald).
- `build_content.py`, `trackcheck.py`: tracks en uitvoer per deel; `trackcheck.py` leidt het deel af uit de id.
- `scanpipe.py`: nieuwe stap `confirm` (qwen bevestigt tracknummer, dynamiek en articulatie per stuk; zie scanplan).
- Keten op deel 2 (blz. 61 tot 114) gestart.

### Open
- `sync.mjs` faalt al vóór deze wijziging: hij wacht op een zichtbare tellen-laag terwijl de testinstellingen enkel notennamen aanzetten.
- `offline.mjs` niet gedraaid: een andere Vite-preview (poort 4174) blokkeert een tweede preview.

## 2026-12-17 (12): Luisterquiz, Kleur de klap en klapoefening in de app; afspraken voor de scancontrole

### Wat
- Nieuw (SPEC §4.11, `app/src/special.ts`): `type: klapoefening` (ritme op één lijn zoals in het boek), `type: luisterquiz` (geen cursor), beide standaard met enkel de boek-track; noten met `!` (antwoord bij `exercise: oplossing`, anders dikke noten); `showtime: no` verbergt de maatsoort. Optie **Oplossing** in het groepje Opdracht kleurt het antwoord groen.
- Omgezet: Luisterquiz (track 6, antwoord keuze 2 van blz. 53), Kleur de klap (tracks 15 en 16, antwoord van blz. 53); Ritme-klapoefening met dikke noten in plaats van accenten. Tijdskaarten met de hand uit de aanzetten (de track speelt het stukje twee keer; enkel de eerste keer).
- `hls2musicxml.py` en `build_content.py`: markering `!` (attribuut `hls-mark`) en `showtime`.
- `docs/scanplan.md`: meting met controle B op les 1 en 2 en de beslissingen van David (qwen bevestigt twijfelgevallen, Sonnet doet de beeldcontrole).
- Helptekst, README en SPEC bijgewerkt.

## 2026-12-17 (11): keten op deel 1, les 1 en 2 omgezet (blz. 1 tot 11)

### Wat
- `scanpipe.py` op blz. 1 tot 10 (9 minuten), elk stuk nagekeken tegen de scan (controle B), verbeterd en met tijdskaart in de content: les 1 (Open de brug!, Samen en alleen, De stoomwals, Let's Rock Doc! met 4 maten solo, Berg en dal, Vingergymnastiek) en Noot voor noot (blz. 7, bij les 1). Lesbalk van les 1 in `lessen.json`.
- Les 2 (blz. 10 en 11): Oud nieuws, Nieuwe tonen, Ritme-klapoefening 4/4 en 3/4 (tracks 10 en 11, aftellen met de hand bepaald), Alfred Jodokus Kwark, Op vakantie, Vier is te veel, Vingergymnastiek, De legatoboog; lesbalk en echo-oefening (track 8, tonen do re fa) in `lessen.json`.
- Fouten die de keten liet liggen: hele noten op een hulplijn (Open de brug, Nieuwe tonen), kleine noten (Samen en alleen), valse tekens (ff, accent, staccato), oefeningen in kolommen (Vingergymnastiek) en ritmes op één lijn (Ritme-klapoefening) helemaal fout; op blz. 10 verzon het taalmodel tracknummers (het boek drukt ze daar niet af; ze kloppen toevallig met de volgorde).

### Open
- Luisterquiz (blz. 9, track 6, antwoord op blz. 53): keuzeopdracht, nog niet omgezet.
- Echo track 8: maatsoort (4/4) en opmaat nog niet nagegaan.
- Kleur de klap (blz. 11, tracks 15 en 16): luisteropdracht, niet omgezet.
- Ritme-klapoefening (les 2): `type: klapoefening` (één ritmelijn, dikke noten als accent) kent de app nog niet.

## 2026-12-17 (10): gedetailleerde controle van de A3-scans

### Wat
- Alle 172 scans gecontroleerd op scheefstand, scherpte, strepen, randen, afmetingen en pennotities: alles bruikbaar.
- Keten op blz. 42 tot 51 met de A3-scans: 94,8% juiste noten (A4: 93,3%).
- `tools/scanpipe.py`: tekstregels voor de titels: te hoge "woorden" (muziek als letters gelezen) vallen weg en alleen woorden van gelijke hoogte vormen een regel (Carmen en Taiga werden verkeerd uitgeknipt).
- `CLAUDE.md`: stand van de scans (hele boek op A3, werkwijze met `new scans/` en `scanimport.py`, volgende stap).

### Open
- Keten op deel 1, dan deel 2 en 3 (telkens verslag om na te kijken); app-aanpassingen vóór het eerste stuk van deel 2.
- Vraag aan David: Hittegolf (`083-hittegolf.hls`) maat 2, 4, 8 en 12 aanpassen zoals in het boek?
- `trompet-scans/oud-a4/` (629 MB) mag weg.

## 2026-12-17 (9): deel 3 opnieuw gescand op A3; hele boek op A3

### Wat
- Deel 3 (blz. 115 tot 172) op A3 op de fileshare, nagekeken; oude A4-scans in `oud-a4/deel3/`, mails opgeruimd.
- `tools/scanimport.py`: de reeks per TIFF geldt ook als maar 2 nummers gelezen zijn, zolang meer gelezen nummers passen dan tegenspreken.

## 2026-12-17 (8): deel 2 opnieuw gescand op A3

### Wat
- Deel 2 (blz. 61 tot 114) op A3 op de fileshare, nagekeken; oude A4-scans in `oud-a4/deel2/`, mails opgeruimd.
- `tools/scanimport.py`: meerdere mappen en submappen; dezelfde bijlage telt één keer; een dubbel gescande bladzijde: de beste scan wint (rand, rechtheid), de keuze in `import.json`; bladzijden blijven op schijf in plaats van in het geheugen.

## 2026-12-17 (7): deel 1 opnieuw gescand op A3

### Wat
- Deel 1 (blz. 1 tot 60) staat nu op A3-scans op de fileshare; nagekeken op volledigheid, de oude A4-scans in `oud-a4/deel1/`, mails opgeruimd.
- `tools/scanimport.py`: verkeerd of niet gelezen bladzijdenummers worden verbeterd uit de reeks per TIFF (de documentinvoer telt per 2 op of af); de richting volgt de reeks.

## 2026-12-17 (6): A3-testscan goed; inlezen van de printermails; proefrun

### Wat
- Testscan van blz. 1 tot 12 op A3 nagekeken: de rugkant staat er volledig op. Zo het hele boek opnieuw scannen.
- `tools/scanimport.py`: printermails (.msg) naar `pNNN.tif` (uitknippen uit het A3-vlak, rechtdraaien, bladzijdenummer gelezen door `qwen3.8:27b`, ontbrekende nummers uit de buren, ontbrekende en dubbele bladzijden gemeld).
- `tools/scanpipe.py`: `--scans` en `--work` voor een run buiten de fileshare en `content/work`.
- `tools/musicxml2hls.py`: hele rustmaat telt als volle maat; nieuwe melding "lege maten" (gemiste hele noten op een hulplijn, kleine solonoten); geen melding meer voor een stuk zonder voortekening.
- Proefrun van de hele keten op de testscan: 12 bladzijden in 11 minuten; bevindingen in `docs/scanplan.md`.

## 2026-12-17 (5): keten van scan naar .hls

### Wat
- `tools/scanpipe.py`: per bladzijde opschonen (potlood, gekleurde pen), indeling (qwen3.8:27b), titels (Tesseract) en notenbalken zoeken, per stuk uitknippen, Audiveris, omzetten, controleren, verslag (`content/work/<deel>/verslag.html`). Stappen hervatbaar; niets gaat vanzelf naar `src/`.
- `tools/musicxml2hls.py`: MusicXML naar `.hls` (noten, rusten, bogen, overbindingen, articulatie, dynamiek, herhalingen, volta's, sprongen, meerdere maten rust, notenbalkindeling, duetten). Heen en terug door de 24 nagekeken stukken: 100%.
- `tools/scanrender.mjs`: weergave met Verovio voor het verslag. `tools/scanlayout.py`: voortekening en maatsoort per item, denken standaard aan.
- Klapduetten: een getekende notenbalk rond elke ritmelijn laat Audiveris het ritme lezen.
- Gemeten op blz. 42 tot 51: gemiddeld ongeveer 93% juiste noten (details in `docs/scanplan.md`). Gevonden: Hittegolf (`083-hittegolf.hls`) wijkt in maat 2, 4, 8 en 12 af van het boek; voorgelegd aan David.

## 2026-12-17 (4): keten voor de scans, begin; rugkant van de scans afgesneden

### Wat
- `tools/scanlayout.py`: tekst en indeling van een bladzijde met het lokale `qwen3.8:27b` (Ollama, JSON-schema): lesbalk, en per item titel, soort, track, componist, tempo, opdracht, aantal notenbalken, tonenkader.
- Gevonden: de scans zijn als A4 gemaakt terwijl het boek breder is; aan de rugkant valt 1,5 tot 2 cm weg. Voorstel aan David: opnieuw scannen op een groter formaat (`docs/scanplan.md`).
- Gemeten: een stuk apart uitknippen voor Audiveris geeft veel betere resultaten dan de hele bladzijde.

## 2026-12-17 (3): Audiveris op de echte scans

### Wat
- `tools/omr.sh` verkleint een scan boven 20 megapixel (600 dpi A4) eerst naar 400 dpi; anders weigert Audiveris de bladzijde.
- Eerste meting op de scans van blz. 42 tot 51 tegen de nagekeken stukken, in `docs/scanplan.md`: de meeste stukken 94 tot 100% juist; bladzijden met een klapduet worden als één stuk met twee stemmen gelezen (op te lossen bij het opsplitsen per stuk).

## 2026-12-17 (2): scans van deel 3 klaargezet (enkel documentatie)

### Wat
- Deel 3 op dezelfde manier verwerkt: `trompet-scans/deel3`, blz. 115 tot 172, compleet en gecontroleerd op bladzijdenummer. `LEESMIJ.txt` en `SHA256SUMS` op de fileshare bijgewerkt; de .msg's zijn opgeruimd. Het hele boek (blz. 1 tot 172) is nu gescand; de inhoud is nog niet verwerkt.

## 2026-12-17 (1): scans van deel 1 en 2 klaargezet (enkel documentatie)

### Wat
- Scans van deel 1 en 2 (mails van de printer met meerbladige TIFF's) uitgepakt, gecontroleerd en als één TIFF per bladzijde op de fileshare gezet (`trompet-scans/deel1`, `deel2`; 600 dpi, grijs, verliesvrij, rechtgedraaid, met checksums). Compleet: kaft en blz. 1 tot 60, blz. 61 tot 114. De .msg's in `content/` zijn opgeruimd.
- Vastgesteld: de bladzijdenummers lopen door over de delen; lessen (en tracks) beginnen per deel opnieuw. `docs/scanplan.md` bijgewerkt.
- De inhoud is nog niet verwerkt (gebeurt met het lokale model).

## 2026-12-16 (15): plan voor drie delen in de stukkenlijst (enkel documentatie)

### Wat
- David scant het gecombineerde boek (deel 1, 2 en 3) in; lessen, bladzijden en tracks nummeren per deel opnieuw.
- **Beslissing:** de stukkenlijst blijft voorlopig zoals ze is; eerst proberen met het nieuwe materiaal, pas aanpassen als ze onhandig blijkt. Het voorstel (huiswerk bovenaan, rij met de delen, rij met lesnummers, enkel de huidige les open, zoeken over alle delen) staat in SPEC §4.1.
- Vastgelegd wat wel nodig is vóór het eerste stuk van deel 2: het deel in de id van een stuk (ook sleutel van de opgeslagen gegevens en de weekplanner), meer dan één deel laden, deel + les in de lesgegevens en de planner. In SPEC §4.1, `docs/scanplan.md` en CLAUDE.md.

## 2026-12-16 (14): controle van de publieke repo op auteursrecht en gevoelige gegevens

### Wat
- Volledige geschiedenis (alle commits) en de huidige bestanden nagekeken:
  - geen bestanden uit het boek: nooit een `.hls`, mp3, foto, scan, lesgegevens of tijdskaart uit `content/` gecommit; enkel het eigen demostuk;
  - geen tekst uit het boek: de zinnen uit de lesgegevens komen nergens voor; het voorbeeld in de README is verzonnen; de voorstellenpagina gebruikt een verzonnen melodie;
  - geen wachtwoorden: de wachtwoorden van de accounts en van de FTP komen in geen enkele commit voor; geen sleutels of tokens;
  - de klanken in `app/public/klank/` zijn vrij te gebruiken (midi-js-soundfonts, CC BY / CC BY-SA 3.0, met naamsvermelding);
  - geen releases, wiki, issues of GitHub Pages; `.htpasswd` en `data/` op de server geven 403.
- Opgeruimd in de huidige documentatie: de namen van de andere gebruikers (accountnamen) en de verwijzingen naar een lokaal bestand met wachtwoorden. Nieuwe harde regel **Privacy** in CLAUDE.md. In de oudere commits staan die namen nog (enkel voornamen, geen wachtwoorden).

## 2026-12-16 (13): klank in tab Les, lesdatum van de weekplanner, kader bij slepen, aftellen vóór maat 1

### Wat
- **Tab Les, vingerzettingen (en de tonen bij een echo):** een getikte noot klonk altijd met de gegenereerde klank zolang er nog niets afgespeeld was (de speler kende de gekozen klank pas bij het afspelen). Nu vraagt de speler de gekozen Trompetklank op (`player.voiceOf`) en laadt hij de opnames eerst als ze er nog niet zijn. Test in `voice.mjs`.
- **Weekplanner, lesdatum:** de week (Vandaag, De week) begon op vrijdag 18/12 omdat als lesdatum donderdag 17/12 (de volgende les) stond. De planner verwacht de datum van de les die je net gehad hebt. Nu:
  - het formulier zegt dat ("Datum van de les die je net gehad hebt", de week begint de dag erna) en weigert een datum in de toekomst;
  - een bestaand plan met een lesdatum in de toekomst toont een waarschuwing met **Week verplaatsen** (datum kiezen; de taken blijven, `moveLesson`);
  - de lesdag hoeft geen donderdag te zijn: de weekdag van de ingevulde les telt, en het volgende formulier stelt die weekdag voor;
  - dagen vóór het invoeren of verplaatsen tellen niet als gemist (`startedOn`); vroeger kwamen al hun taken op vandaag terecht.
  - Nieuwe test `weekdate.mjs`.
- **Slepen over maten:** het blauwe gestippelde kader rond de eerste maat tijdens het slepen was een overblijfsel van de manier met twee tikken; het is weg bij slepen (bij twee tikken in de maatnummering blijft het, tot de tweede tik).
- **Aftellen vóór een zin vlak na de opmaat** (maat 1 en 2, Aftellen 2 maten): met de boek-track nam de speler enkel de maten vóór de zin als aftellen, hier alleen de opmaat van twee achtsten. Nu vult het aftellen van de opname aan tot de gekozen lengte (`leadIn` in `player.ts`), met de tellen in de kop. Zonder track telde de app al volle maten. Test in `countin.mjs`.
- Alle tests slagen.
- README bijgewerkt (aftellen `leadIn`, klank bij een getikte noot, test `weekdate.mjs`).

## 2026-12-16 (12): aftellen ook bij een zin; twee nieuwe accounts; status "Verfijnen"

### Wat
- **Aftellen bij een zin** (vraag van David: bij een gekozen zin begon het spelen meteen, zonder tijd om van de play-knop naar de trompet te gaan): het aftellen gaat bij een eigen zin niet meer vanzelf uit; het volgt de instelling (Aftellen aan/uit, lengte bij Metronoom: zoals het boek, 1 of 2 maten). De zin telt enkel vóór de eerste keer af, de herhalingen volgen meteen (de wens van 2026-12-15). Het hele stuk telt zoals voorheen elke keer af. `player.ts`: `counts()` en `pass`, `trackLead()`; `main.ts`: één aftelinstelling voor zin en hele stuk.
- **Twee nieuwe accounts** geactiveerd voor leerlingen met het boek (in `deploy/accounts.txt` en `deploy/.htpasswd`, beide lokaal). Hun oefengegevens komen vanzelf in een eigen map in `trompet/data/`.
- **Status "Bijna klaar" heet nu "Verfijnen"** (vraag van David), in de app, de helptekst en de SPEC.
- Tests: `countin.mjs` uitgebreid (zin telt af, herhaling niet, met en zonder boek-track); `beats.mjs`, `source.mjs`, `solo.mjs` en `carry.mjs` aangepast aan het nieuwe gedrag. Alle tests slagen.

## 2026-12-16 (11): boek-track, trompet en metronoom strakker samen (aanleiding: track 98)

### Wat
- **Onderzocht (track 98, La Danza In-Con-Tra):** de tijdskaart klopt met de opname (de opmaat van de trompet op 4,615 en 4,934 s, de begeleiding op tel 1 en 3, hoge Db5 op de verwachte plaatsen; hooguit 20 ms verschil). In een headless browser klinken track, trompet en maattik samen binnen ongeveer 20 tot 30 ms, op 100 % en op 70 %. Aan de gegevens van het stuk is dus niets veranderd.
- **Oorzaken in de speler, verholpen** (`player.ts`):
  - De boek-track ging via het `<audio>`-element rechtstreeks naar de luidspreker, de klikken en de gegenereerde trompet via de AudioContext. Op een tablet of met een Bluetooth-luidspreker hebben die twee wegen elk hun eigen vertraging, zodat de track achterop kan lopen. De track gaat nu ook door de AudioContext (`createMediaElementSource`, volume via een GainNode): één weg, één vertraging. De cursor houdt daar rekening mee (outputLatency).
  - `audio.currentTime` is grof en springerig (tot tientallen ms). Klikken, trompet en cursor volgen nu een gladde trackklok (`trackNow`): een rechte lijn op de klok van de AudioContext die currentTime langzaam volgt, en meteen bijspringt bij een sprong (lus, zoeken, haperen) of een tempowijziging.
- Een stuk als track 98 (korte staccato-achtsten, begeleiding op de tussentellen) laat elk verschil het best horen; de verbetering geldt voor alle tracks.
- Tests: alle bestaande tests slagen.

## 2026-12-16 (10): Help-knop, naamsvermelding en licentie

### Wat
- **Help-knop** helemaal rechtsboven (ook op de gsm, ook in de demo): een venster met een inhoudsopgave en uitleg over de tabbladen, de weekplanner, oefenen (afspelen, boek-track, tempo, aftellen, herhalen), zinnen en verloop, de groepjes (Lagen, Weergave, Vingers, Solo, Duet, Opdracht, Metronoom), status en oefentijd, les en echo, solo/duetten/opdrachten, offline en sync. Sluiten met ✕, Escape of naast het venster tikken. In de demo staat bovenaan een korte uitleg over de demo.
- **Over deze app** onderaan het helpvenster: gemaakt door David Steeman, met Claude (Opus 5.5, Anthropic) en Qwen3.8; licentie; gebruikte onderdelen (Verovio, midi-js-soundfonts) met hun licentie; link naar de broncode.
- **Licentie:** nieuw `LICENSE` (MIT voor de code). Uitdrukkelijk niet gedekt: het lesmateriaal uit het boek (De Haske) en de onderdelen van derden.
- **Welkomstpagina** (inlogscherm): tekst nu "enkel voor wie het boek aangekocht heeft, met een account", en onderaan dezelfde naamsvermelding en licentie.
- Test: nieuw `help.mjs` (plaats van de knop op tablet, portret en gsm in alle tabbladen, inhoud, sluiten).

### Beslissing
- Standaard het eigen inlogscherm tonen in plaats van de browserdialoog is besproken: dat vraagt een eigen formulierlogin met PHP-poortwachter voor alle bestanden (of een open welkomstpagina met de app op een ander adres). David houdt het zoals het is: basic auth, het welkomstscherm enkel na Annuleren.

## 2026-12-16 (9): blogpost over de app

### Wat
- Blogpost "A Practice App for Trumpet Lessons" (EN + NL) staat live op https://www.steeman.be/posts/a-practice-app-for-trumpet-lessons/ (repo `website-steeman.be`, media in `static/images/trompet-oefenapp/`). De post linkt naar de demo en naar deze repo.
- Schermafdrukken en drie filmpjes komen uit de live demo; één filmpje van 13 s toont 4 maten van een stuk uit het boek met de boek-track (kort citaat, met toestemming van David).
- Filmpjes met geluid: een Playwright-script (lokaal, niet gecommit: het verwijst naar een stuk uit het boek) stuurt alle Web Audio ook naar een MediaRecorder en logt wanneer de boek-track start; ffmpeg legt het geluid (en het mp3-stuk) onder het beeld, gelijkgezet op het eerste frame met de rode afspeelknop.

### Opgemerkt, nog te doen
- Op een gsm (412 px breed) lopen de labels "Opdracht" en "Metronoom" in de groepjesbalk in elkaar.

## 2026-12-16 (8): verloop van het stuk (pijlen en schema), aftellen 1 of 2 maten

### Wat
- **Verloop** (SPEC §4.6): boven de maatnummers een blokjesschema van het stuk (Intro, A, A′, B, ... met de maten en hoe je er komt: herhaling, volta, D.C., D.S., Coda); tikken op een blok speelt vanaf daar, het blok dat speelt licht op. Op de partituur genummerde labels waar de speelvolgorde springt ("1 ↩" bij het vertrek, "▸1" waar je verdergaat), in kleur per soort sprong, vrij geplaatst van vingerzettingen, tekens en teksten. Aan/uit met Weergave > Verloop (standaard aan); enkel bij stukken met een herhaling of sprong.
- **Aftellen instelbaar** (SPEC §4.4): Metronoom > Aftellen: Zoals het boek (standaard), 1 maat, 2 maten. Met de boek-track vanaf het begin blijft het de opname; vóór een zin 1 of 2 maten van de opname.
- Overlappingstest kijkt nu ook naar de spronglabels (0 overlappingen).
- Tests: nieuw `flow.mjs`, `countin.mjs`.

## 2026-12-16 (7): echo-oefeningen uitgeschreven in noten

### Wat
- De echo's van track 86, 89 en 93 zijn uit de opname uitgeschreven (content: `p44-echo-86`, `p46-echo-89`, `p48-echo-93`, `type: echo`, tijdskaarten `sync/086`, `089`, `093`). Elke oproep is 2 maten ("luister"), daarna 2 maten om na te spelen ("jij").
- Een echo-oefening opent nu zoals een stuk: boek-track met cursor, tempo, Zin, Lagen, Weergave (ook uitgeklapt), Vingers, Opdracht, Metronoom. De vragen (tonen, maatsoort, opmaat) staan boven de partituur; noten, voortekening, maatsoort en tellen zijn verborgen tot "Toon de noten (oplossing)".
- De echo-stukken staan niet dubbel in de stukkenlijst en niet in de weekplanner of het tabblad Les.
- Werkwijze van het uitschrijven: oproep min echomaat (zelfde begeleiding) om de trompet over te houden, per achtste de best passende toon uit het kader, tel en begin gefit op de aanzetten, getoetst met `trackcheck.py`. Onzeker: het ritme van de tweede helft van sommige maten in 89 (herhaalde noten) en de si in maat 6 van 93.
- Tests: nieuw `echoscore.mjs`; `echo.mjs`, `echopick.mjs`, `weekex.mjs` aangepast.

## 2026-12-16 (6): hele stuk door te slepen, uitgeklapt bij duetten, trompetklank kiezen, echo met bedieningsbalk

### Wat
- **Slepen over het hele stuk** kiest "Hele stuk" (ook bij een stuk dat met D.C. al Fine eindigt: slepen over alle maten). Test in `taps.mjs`.
- **Uitgeklapt werkt bij duetten**: `unroll.ts` schrijft beide partijen en de noten van de andere stem uit; de cursor volgt ook stem 2. Test `unrollduet.mjs`.
- **Trompetklank kiezen** (groepje Metronoom): A gegenereerd (standaard), B FluidR3, C Musyng Kite, D FatBoy. Een set wordt pas geladen als je ze kiest (31 opnames, ongeveer 0,9 MB; met Offline beschikbaar maken ook offline); de keuze wordt gesynchroniseerd; de andere stem van een duet blijft gegenereerd. De demo heeft de opnames ook. Test `voice.mjs`.
- **Echo-oefening met de bedieningsbalk** van het oefenscherm: afspelen/stoppen, trager en sneller (50 tot 120 %, zelfde toonhoogte), herhalen, en een schuifbalk om in de track te springen. De groepjes (Zin, Lagen, ...) zijn er niet: er is geen partituur.

## 2026-12-16 (5): tikken en slepen, echo en opdrachten in de weekplanner, klankvoorbeeld

### Wat
- **Tikken op een maat speelt af vanaf daar**; **slepen over maten maakt een eigen zin** (opdracht van David). Tik binnen de gekozen zin: tot het einde van de zin; erbuiten: het hele stuk. Slepen zijwaarts beginnen (op en neer scrolt). Twee tikken in de maatnummering maakt nog altijd ook een zin. Een tik wordt bij het loslaten afgehandeld: op een aanraakscherm stuurde Chrome na een sleepbeweging soms geen klik. Test `taps.mjs` (muis en aanraken); `beats.mjs` maakt zijn zinnen nu via de maatnummering.
- **Echo-oefeningen uit het tabblad Les gehaald** (ze staan in de stukkenlijst). **Weekplanner:** echo-oefeningen (in het huiswerkformulier, aangevinkt) en de opdrachten uit het boek (notennamen, komma's) worden taken vanaf zaterdag; Start opent de echo of zet de opdracht aan. Test `weekex.mjs`; `echo.mjs` werkt nu via de stukkenlijst.
- **Klankvoorbeeld** `/trompet/voorstellen/klank.html`: een eigen melodie (niets uit het boek) met de huidige klank en drie sets opnames (FluidR3, Musyng Kite, FatBoy; even luid gemaakt), ook als toonladder over het hele bereik. Toonhoogte van de opnames nagemeten (pyin). Wacht op de keuze van David.
- Vraag van David: de optie "Uitklappen" staat in het groepje **Weergave** als **Uitgeklapt**.

## 2026-12-16 (4): plan voor het inscannen van het boek, lokale hulpmiddelen

### Wat
- Plan in `docs/scanplan.md`: scannen (600 dpi grijswaarden TIFF), noten met Audiveris, tekst en indeling met het lokale `qwen3.8:27b`, automatische controles (ook tegen de cd), daarna controle door Claude (eerst elke bladzijde, later gericht) en David.
- Geïnstalleerd: Audiveris 5.11.0 (`/opt/audiveris`), Tesseract-taaldata in `tools/.tessdata/`, basic-pitch (ONNX) in `tools/.venv-scan/`. Nieuw: `tools/omr.sh` (scan naar MusicXML), `tools/omrcompare.py` (meet een OMR-resultaat tegen een nagekeken stuk).
- Ollama: modellen blijven niet meer permanent geladen (`OLLAMA_KEEP_ALIVE=5m`, was `-1`), op vraag van David.
- Eerste meting op een gsm-foto: Audiveris las 75 van 76 noten van Swingmars juist, maar miste 3 maten (gebogen pagina); `qwen3.8:27b` is goed voor tekst en indeling, niet voor de noten zelf (11/16 toonhoogtes).

## 2026-12-16 (3): echo in de stukkenlijst, nieuw app-icoon overal

### Wat
- **Echo-oefeningen in de stukkenlijst** (wens van David): per les in de volgorde van het boek (les 17: Tussen de Wolga en de Lena, Het mannetje met de posthoorn, Echo-oefening, Café Cappuccino). Gekozen toont het oefenscherm de echokaart in plaats van de partituur (track, tonen, vragen); bij herladen blijft ze open. `echoCard`/`bindEcho` zijn nu losse functies in `lesson.ts`, gebruikt door het tabblad Les en `openEcho` in `main.ts`. Test `echopick.mjs`.
- **App-icoon**: Chrome op de tablet installeerde de app nog met het oude, donkere icoon. Oorzaak: het manifest en de iconen kwamen uit de cache van de service worker (cache first) onder dezelfde bestandsnamen. Nu: nieuwe namen `trompet-v2-64/180/192/512.png`, manifest met `id`, aparte `any`- en `maskable`-iconen en een lichte `background_color` (opstartscherm), en de service worker haalt het manifest altijd eerst van het net. Een al geïnstalleerde app moet je eenmaal verwijderen en opnieuw installeren (Android werkt het icoon van een geïnstalleerde web-app zelf pas na dagen bij).

## 2026-12-16 (2): duetten nagekeken door David

### Wat
- **Stemkeuze bij een duet**: de notenbalken wisselen niet meer van plaats (stem 1 blijft boven, zoals in het boek). Kies je stem 2, dan springen de cursor, tellen, notennamen en vingerzettingen naar de onderste balk en speelt de app stem 1 (`playVoice2` in `duet.ts`; `readRests` leest de rusten van jouw stem, `Piece.voicePart`).
- **Minimumgrootte van de partituur**: de zoom zakt nooit meer onder de normale grootte (48, op een smal scherm 36). Swingmars werd op een gsm (412 px breed) verkleind tot 5,4 px lijnafstand, nu 6,5 px en de partituur scrolt mee. Ook andere lange stukken scrollen nu op kleine schermen in plaats van te krimpen.
- Tests: `duet.mjs` aangepast (balken blijven staan, rusten van stem 2 onderaan, cursor in de onderste balk); alle andere tests groen, 0 overlappingen.

## 2026-12-16: duetten en klapduetten

### Wat
- **Twee stemmen** in het formaat (`=== stem 2`), de build (partij P2 met akkolade, `partner` in de json) en de app (SPEC §4.11).
- Groepje **Duet**: kies stem 1 of 2 (jouw stem bovenaan, de cursor volgt ze), de app speelt de andere stem met een rondere klank en eigen volume.
- **Klapduet**: ritmenotatie, beide stemmen als handgeklap, **Meetikken** met per noot op tijd / te vroeg / te laat en een telling van de gemiste noten.
- Omgezet (privé-repo): Klapduet blz. 49, *Let's Go!* (les 19), *Swingmars* (les 20). Gelezen van de foto's en nagekeken tegen de weergave; door David na te kijken.
- Rechtgezet: het weekraster in Vandaag kromp tot hoogte 0 bij veel taken (flex), nu niet meer.
- Tests: `duet.mjs`; alle andere tests opnieuw groen, 0 overlappingen.

## 2026-12-15 (12): echo-oefeningen

### Wat
- Tabblad **Les**: per les de **echo-oefening** van het boek (les 17 track 86, les 18 track 89, les 19 track 93): de track, de gebruikte tonen uit het kader (tik = horen, met vingerzetting) en de vragen maatsoort (3/4 of 4/4) en opmaat (ja/nee) met controle. Test `echo.mjs`.
- De antwoorden staan niet in het boek: afgeleid uit de opname (aftellen en akkoordwissels; de methode gaf de juiste maatsoort bij alle zeven stukken met gekende maatsoort). Door David na te kijken.
- `build_content.py` kopieert de echo-tracks mee; offline beschikbaar maken neemt ze ook mee.
- Track 83 (echo van blz. 42) nog niet: de track begint met Hittegolf, terwijl het kader andere tonen geeft. Vraag aan David.

## 2026-12-15 (11): opdrachten uit het boek: notennamen en komma's

### Wat
- Nieuw groepje **Opdracht** (SPEC §4.11) met twee opdrachten op de partituur (`exercises.ts`, `exerciseview.ts`, test `exercises.mjs`):
  - **Notennamen:** een noot licht op, kies do, re, mi, ...; groen/oranje/rood per noot, de toon klinkt bij een juist antwoord, score op het einde, ook door elkaar.
  - **Komma's zetten:** tik waar je ademt, Vergelijk met de komma's van het boek of met het voorstel van de app.
- `.hls`-header `exercise:` (notennamen, kommas): Carmen en de toonladders (notennamen), Het mannetje met de posthoorn en Michael, Row the Boat (komma's). Opdracht krijgt dan een stip en de opdracht het label "uit het boek".
- Eigen komma's worden bewaard en gesynchroniseerd (`hls:commas:<stuk>`, nieuwste wint).

## 2026-12-15 (10): partituur uitgeklapt, overlappingen weg, demo-modus

### Wat
1. **Uitgeklapt** (Weergave, SPEC §4.6): de hele partituur in speelvolgorde, herhalingen, volta's en D.S. al Coda voluit, zonder herhalingstekens; kleine opschriften "herhaling", "volta 1/2", "na D.S.", "Coda"; maatnummers van het boek. Zinnen, tijdskaart, statistiek en voorspellend meescrollen werken (`unroll.ts`, test `unroll.mjs`: taiga 24 maten wordt 46, cursor loopt door tot het einde, de volgende notenbalk is altijd zichtbaar).
2. **Overlappingen** (vraag van David): na het tekenen schuift `untangle` (score.ts) maatnummers boven vingerzettingen, ademkomma's en voltahaken, en teksten boven elkaar ("Coda" boven "D.C. al Coda", "solo" boven "Fine"). Wat boven de partituur uitsteekt, krijgt bovenaan ruimte (ook Verovio's binnenste svg knipte af). Fine, D.S./D.C. en het teken "naar Coda" staan nu tegen de maatstreep in plaats van erover (`<offset>` in hls2musicxml.py). Test `overlap.mjs`: 34 overlappingen in 13 stukken, nu 0 (ook in de demo en uitgeklapt).
3. **Juiste D.S.-herkenning:** een maat met D.S. die eerst een herhaling afsluit (taiga maat 17) werd al bij de eerste doorgang als "na D.S." aangeduid; nu pas wanneer de sprong echt naar het segno gaat (`jumpTaken` in timeline.ts, ook voor de maatlabels).
4. **Demo-modus** (SPEC §4.15, beslissing van David: eigen voorbeeldstuk): `/trompet/demo/` zonder login met *Zonnige wandeling* (zelf gecomponeerd: opmaat, bogen, overbindingen, staccato, accenten, volta 1 en 2, segno, D.S. al Coda, Coda, dynamiek, rit., fermate, solomaten), een demo-les, geen track, geen sync, opslag gescheiden van de echte app. Wie het inloggen annuleert, krijgt een welkomstpagina met Inloggen en Demo bekijken. `tools/build_demo.sh` controleert dat er niets uit het boek in de demo zit; `tools/deploy.sh` zet hem online. Test `demo.mjs`.

## 2026-12-15 (9): voorbeeldsolo bouwt voort op de melodie van het stuk

### Wat
- De knop **Voorbeeld** van de solo-editor maakte losse ritmes met willekeurige stappen: klopte met de maat, maar niet met het stuk (feedback David). Nu (`exampleSolo` in `solo.ts`): zinnen van vier maten, elk gebouwd op vier maten van de eigen melodie: thema met versieringen, sequens (een toon hoger/lager), uitwerking (omkering, ritme van een andere maat, doorgangsnoten, samengevoegde noten), slot met het einde van het thema. Zinseinden op een lange noot (kwint halverwege, slottoon op het einde).
- Toonhoogten worden als plaats in de toonset bewaard (`placeOf`), zodat de vorm van de melodie blijft ook in een klein kader; een zin die buiten het kader valt schuift op.
- Test `solomelody.mjs`: 200 voorbeelden, allemaal in het kader, eerste zin volgt het ritme van het thema, slot op do, elke zin eindigt op een lange noot, geen grote sprongen, telkens anders.

## 2026-12-15 (8): solo-editor, knop Wis maat

- Nieuwe knop **Wis maat** in de bewerkbalk: wist alle noten in de maat van de gekozen noot (ongedaan te maken met ↶). Test in `solo.mjs`.

## 2026-12-15 (7): solo-editor (zelf noten schrijven in de solomaten)

### Wat
Uitgewerkt met David (SPEC §4.16) en gebouwd:
- **Knop Solo** (potlood) bij stukken met maten om zelf in te vullen (`rest:N "solo"` in de bron; nu Power Zone, maat 9 tot 23). Bewerkmodus met een lichtgele achtergrond achter de solomaten en een knoppenbalk boven de partituur; Klaar sluit hem.
- **Tikken op de notenbalk:** hoogte = toon, plaats = moment; nog eens tikken op dezelfde noot = volgende duur (hele, halve, kwart, achtste, zestiende); tikken op een andere hoogte = andere toon. Een noot die niet past, wordt korter. De balk toont toon, duur en hoeveel tellen nog vrij zijn.
- **Tonen:** Boek (kader uit het boek: Power Zone do mi♭ fa sol si♭ do, nieuwe header `tones:`), Geleerd (alle tonen van de stukken en lessen tot en met deze les), Toonladder (toonsoort van het stuk).
- **Knoppen:** ▲ ▼, Punt, Binden (ook over de maatstreep), Wis, ongedaan maken/opnieuw, Kopieer maat, Voorbeeld (voorbeeldsolo uit de ritmes van het stuk en de gekozen tonen), Alles wissen.
- De solo speelt af met de trompetklank en alle lagen; bewaard per stuk en gesynchroniseerd (`hls:solo:<stuk>`, nieuwste wint).
- Bouwscript: header `tones:` en `fill: true` voor de maten van een `rest:N "solo"`. De speler laadt de track niet opnieuw als enkel de solo veranderde.
- Test `app/.tests/solo.mjs` (29 controles); week, phone, beats, layers, source, dim, scroll, carry: ok.

## 2026-12-15 (6): maten buiten een zin volledig grijs, volta's in Nacht in Afrika

### Wat
1. **Maten buiten de gekozen zin worden volledig grijs** (en kleurloos): niet meer noot per noot, maar de hele maat, zodat ook waardestrepen, bogen, overbindingen, voortekens, punten, articulatie, vingerzettingen en hulplijnen mee grijs worden. Ook de voltahaken (als geen van hun maten gekozen is), de grote dynamiektekens en de ringen om verlengpunten. Test `dim.mjs`.
2. **Nacht in Afrika (track 85):** de omzetting zette vier keer een eerste volta. Nagekeken tegen de foto van bladzijde 43: volta 1 over maat 5 tot 8 (herhaling naar het begin), volta 2 over maat 9 tot 12. Speelvolgorde nu 1 tot 8, 1 tot 4, 9 tot 12 (16 maten, zoals de tijdskaart).

### Notes
- Bij het opnieuw bouwen kwamen de onafgewerkte stukken van les 18 mee in de index; die zijn er weer uit gehaald (bronbestanden tijdelijk opzij, build, terug). Wie `build_content.py deel1` volledig draait, krijgt les 18 mee: tot les 18 klaar is, de bestanden van les 18 opzij zetten of `--only` gebruiken.

## 2026-12-15 (5): weekplanner werkt met de status

### Wat
1. **Overdracht naar de nieuwe week volgens de status** in plaats van rood/oranje: elk stuk van vorige week dat nog niet gekend is komt terug, met een taak die bij zijn status past (nieuw of ontdekken: ritme, 70%; aanleren: traag, 75%; bijna klaar: op vol tempo). Gekende stukken en stukken die deze week opnieuw huiswerk zijn, komen niet als herhaling terug.
2. Stukken die verder staan (bijna klaar, gekend) krijgen hun zinnen later in de week (en vallen eerst weg als de tijd krap is).
3. Het huiswerkformulier toont welke stukken terugkomen, met hun status.
4. Teksten van de taken zonder Gelukt/tempotrainer en kleuren.
5. Test `carry.mjs` (twee weken naspelen met verschillende statussen).

## 2026-12-15 (4): oefentijd per stuk en sync tussen toestellen

### Wat
1. **Oefentijd per stuk** in de statistieken (status van het stuk, samen met "× geoefend" en het gewone tempo). Telt van het openen van een stuk tot het sluiten; na 5 minuten zonder handeling of als het scherm uitgaat is het oefenen gedaan (de tijd na de laatste handeling telt niet).
2. **Sync tussen toestellen** via `sync.php` op de eigen site, achter de login, per account (requirements in SPEC §4.13). Gesynchroniseerd: instellingen, per stuk de eigen zinnen, markeringen, status, speelsnelheid en laatst gekozen zin, het laatst geopende stuk, het weekplan en de statistieken (per toestel, opgeteld). Offline-first; een stip op het icoon toont de toestand.
3. **Bestaande gegevens blijven:** elk toestel verhuist zijn tellingen naar zijn eigen statistieken; bij de eerste sync worden zinnen en markeringen samengevoegd, de hoogste status en het beste tempo gehouden.
4. **Speelsnelheid en zin per stuk:** een stuk opent met de snelheid en de zin waarmee je het laatst oefende (ook op een ander toestel).
5. **Speler:** de cursor en de oplichtende tel lezen de klok één keer per beeldje en met dezelfde marge (één beeldje lang konden ze verschillen; de rusttest van `beats.mjs` faalde daardoor af en toe).
6. Tests: `sync.mjs` (twee toestellen, lokaal met `php -S`), `practice.test.ts` (regels van de oefenklok).

### Notes
- Getest op de hosting (2026-12-15): PHP 8.4, het script ziet de login en mag schrijven in `trompet/data/`.
- Tijdstempels komen van de klok van elk toestel.
- Afspelen zonder iets aan te raken telt als oefenen zolang er binnen 5 minuten weer een handeling volgt (regel van David).

## 2026-12-15 (3): nieuwe vormgeving in de app (voorstel 11)

### Wat
1. **Oefenscherm in de gekozen vormgeving:** donkerblauwe kopbalk met icoon, tabs als segmentknop, stukkenlijst zonder toetsenbord (gegroepeerd per les, met status en filter), vergrootglas voor zoeken; donker oefenscherm met één bedieningsrij (play twee keer zo groot, Boek-track/Trompet, tempo, Aftellen en Herhalen als iconen) en de groepjes Zin, Lagen, Weergave, Vingers (met Noten markeren) en Metronoom als zwevende panelen; de partituur als wit blad met de maatnummering en het aftellen erboven.
2. **Partituur past op het scherm:** de grootste zoom waarbij het hele stuk past (met alle lagen aan, zodat een laag aan/uit de notenbalk niet laat verspringen). Lange stukken scrollen **voorspellend** mee: zodra de cursor een notenbalk binnengaat en de volgende niet helemaal zichtbaar is, schuift de huidige naar boven.
3. **Status per stuk** (nieuw, ontdekken, aanleren, bijna klaar, gekend) in plaats van Gelukt/Nog niet en Rood/Oranje/Groen; de app stelt een volgende status voor uit de laatste drie oefenbeurten.
4. **Zinnen:** enkel "Hele stuk" en eigen zinnen. Een eigen zin zet het **aftellen uit**; "Hele stuk" zet het terug op de laatste manuele instelling.
5. **Icoon:** trompet a (Flaticon) op een lichte achtergrond als favicon, app-icoon en linksboven; nieuwe bestandsnamen (de service worker cachet iconen). Naamsvermelding in README en `index.html`.
6. Tests aangepast aan de nieuwe bediening (schakelaars, stukkenlijst, geen voorgestelde zinnen); nieuw: `scroll.mjs`.

### Notes
- Alle tests slagen: `tsc`, `week`, `phone`, `layers`, `beats`, `source`, `scroll`, `offline` (tegen preview). In `beats` faalde de rusttest één keer op timing; bij herhaling in orde.
- De weekplanner draagt nog "rood/oranje" over; zonder die knoppen blijft dat leeg. Moet de status worden (SPEC §4.12).
- Een app die al op het startscherm staat, houdt mogelijk het oude icoon tot ze opnieuw geïnstalleerd wordt.

## 2026-12-15 (2): voorstel 11, de keuze van David

### Wat
1. **Voorstel 11** op `/trompet/voorstellen/?p=11`: voorstel 2 (alles op één regel) in de stijl van Donker podium, met de donkerblauwe bovenbalk van voorstel 1. Het stuk kies je uit een echte keuzelijst (geen schermtoetsenbord op de tablet); een vergrootglas ernaast opent de zoekfunctie in dezelfde lijst. Noten markeren staat bij Vingers in plaats van bij Zin.
2. Test `app/.tests/voorstel11.mjs` (lijst, zoeken, Vingers met markeren, telefoon).

## 2026-12-15: 10 voorstellen voor de vormgeving van het oefenscherm

### Wat
1. **Klikbare voorstellenpagina** `app/public/voorstellen/index.html` (live op `/trompet/voorstellen/`, achter de login): 10 ontwerpen van het oefenscherm met een zelfverzonnen melodie (geen boekmateriaal). Te bekijken als tablet liggend/staand, laptop of telefoon, met een kort of lang stuk en met een van de drie trompet-icoontjes van David. "Op ware grootte" opent een voorstel schermvullend.
2. In elk voorstel: tabs als één segmentknop, één veld "kies of zoek een stuk" (met filter op status), status per stuk (nieuw, ontdekken, aanleren, bijna klaar, gekend; met een voorstel voor de volgende status), een vaste afspeelbalk (grote play, Boek-track/Trompet, tempo, Aftellen en Herhalen als iconen), ingeklapte groepjes Zin, Lagen, Weergave, Vingers en Metronoom die tonen wat er aan staat en als zwevend paneel openklappen, de aftelbolletjes vóór de maatnummering, en een partituur die in het scherm past en bij lange stukken voorspellend meescrollt (de volgende notenbalk is altijd al zichtbaar).
3. Test `app/.tests/voorstellen.mjs` (screenshots, ook spelend en uitgeklapt).
4. Werkplan `docs/vormgeving-plan.md` met de afspraken van David.

### Notes
- De echte app is nog niet veranderd: eerst kiest David een voorstel en een icoon.
- Gelukt/Nog niet en Rood/Oranje/Groen vallen weg (David stelt het tempo zelf in); de status per stuk komt in de plaats.

## 2026-12-14 (sessie 2): les 20 compleet

### Wat
1. **Les 20 omgezet en live:** Bela Bimba, Power Zone (track 97), La Danza In-Con-Tra (track 98), The Rock & The Roll (track 99), met tijdskaarten. Niet omgezet: Swingmars (duet).
2. **Speelvolgorde bij een volta van meer maten hersteld** (`build_content.py`): in de herhaling speelde de tweede maat van hokje 1 toch mee (raakte enkel Rock & The Roll).
3. `hls2musicxml.py`: tekst en `//` op een regel met `rest:N`.
4. `beats.mjs`: verkeerde stuk-id in de test verbeterd.

### Notes
- Een regel die met `//` begint zonder `|` ervoor wordt genegeerd: een nieuwe notenbalk schrijf je als `| // ...`. De eerdere (GLM-)omzetting van les 20 verloor zo maten.
- `trackcheck.py` werkt niet voor deze drie tracks (achtsten te kort voor de toonhoogtemeting, tempo en aftellen verkeerd geschat). De tijdskaarten komen uit een vast tempo (112, 96 en 120 bpm) met aftellen van 7, 7 en 8 tellen, gemeten op de afteltikken en spectrogrammen.
- Power Zone: de solo is 15 maten plus de maat met de opmaat naar de D.S. (uit de opname).
- Gecommit (privé `76f4667`, app `6a1fac1`) en gedeployed met audio; live nagekeken (401 zonder login, les 20 in de index, mp3-groottes gelijk). `tsc` en de tests `beats`, `layers`, `week`, `phone`, `source` slagen.
- De bestanden van les 18 staan ongecommit in `content/` (onafgewerkt, nog niet tegen de foto's nagekeken).

### Demo-modus in de functionele spec (enkel vastgelegd, niet gebouwd)
- SPEC §4.15 (fase 4): knop "Demo" op het loginscherm, beperkt tot les 19, track 95 (*Melodie van de taiga*), ook server-side.
- Open (SPEC §9 vraag 6): basic auth laat geen eigen knop toe, en de demo toont boekmateriaal zonder login.
- README: `//` enkel binnen een maatregel, volta over meer maten, `rest:N` met tekst.

## 2026-12-14: les 16 live, balk terug, Boek-track en Trompet als losse schakelaars, zoekfunctie

### Wat
1. **Les 16 omgezet en live** (privé-repo `11e8013`): Hittegolf (track 83), English Country Gardens (84), Nacht in Afrika (85), Oefening en Toonladder met de nieuwe toon; lesbalk les 16 in `lessen.json`. Omgezet door een achtergrondagent, daarna door mij gecontroleerd: de gerenderde partituur naast de foto, stuk voor stuk gelijk. Bijzonderheden: bij Nacht in Afrika speelt de opname maat 7 en 8 maar één keer (volgorde 1-8, 1-4, 9-12), daarom staat "1." in de app boven vier maten; het icoon Track 83 staat bij de echo-oefening, de opname begint met Hittegolf.
2. `build_content.py --only 16,19`: alleen die lessen (her)bouwen, de rest blijft in de index.
3. **Balk met de maattelling terug** (David vroeg erom): nummers in speelvolgorde, tikbaar voor een eigen zin, de maat die speelt licht op.
4. **Boek-track en Trompet zijn twee losse schakelaars**; beide aan = de opname met de trompet van de app erbij, gepland op de klok van de opname (`tickTrack`, `playNote(at, n, spq)`). Stil is weg (beide uit). Oude instellingen worden omgezet. Test `app/.tests/source.mjs` (nieuw); `beats.mjs`, `offline.mjs`, `online.mjs` gebruiken de schakelaars.
5. **Zoekfunctie** (SPEC §4.1): zoekvak in de bovenste balk op titel of tracknummer.

### Notes
- De omzetklus voor les 20 (prioriteit) en les 18 viel twee keer uit door het 5-uurslimiet van de klussen; het weeklimiet van GLM staat op 89%. Hervatting gepland na de reset van het weeklimiet (donderdag 17/12 20:00). De automatische hervatting geldt voor deze sessie, niet voor achtergrondklussen.

## 2026-12-13 (sessie 2): omzetten vanaf foto's gestart, les 17 erbij

### Doel
David zette nieuwe foto's in de projectmap (bladzijde 42 tot 47, 50 en 51: les 16, 17, 18 en 20) en koos "de 13 stukken omzetten" als volgende stap. Er blijken ook bladzijde 42 en 43 (les 16) bij te zitten, dus 17 stukken met één stem.

### Wat
1. **Nieuwe hulpmiddelen** (publieke repo, zonder lesmateriaal): `tools/notescan.py` (nootkoppen van één notenbalkregel op een foto zoeken en hun geschreven toonhoogte meten, met plaatje) en `tools/trackcheck.py` (afteltikken, maatbegins en toonhoogtes van een stuk met track meten en `sync/NNN.json` schrijven). `build_content.py` leest nu `countInStart` en `beatPeriod` uit het sync-bestand.
2. **Les 17 omgezet** (privé-repo `aea00de`): *Tussen de Wolga en de Lena* (G groot, 2/4, herhaling), *Het mannetje met de posthoorn* (4/4), *Café Cappuccino* (track 87, 3/4, D.C. al Coda; 6 afteltikken, 152 bpm, tijdskaart).
3. De nieuwe foto's staan in de privé-repo (`4979a8`).

### Resultaat / beperkingen
- Typecheck en de tests (`beats`, `layers`, `week`, `phone`) slagen met 5 stukken in de index.
- De toonhoogtecontrole van `trackcheck.py` is onbetrouwbaar genoeg om alleen op te vertrouwen (begeleiding): bij de nagekeken Carmen geeft ze op 30 van 72 aanslagen een vlag. Ze is een hulpmiddel: cleantjes die kloppen bevestigen, vlaggen vragen een blik op de foto.
- De zoektocht naar het begin van de melodie (na een intro) slaagt niet automatisch: bij de taiga kiest ze 2 tellen te laat. Stukken met een intro vragen een handmatige controle van het aantal tikken.
- Niet gedaan, nog te doen: les 16 (bladzijde 42 en 43), les 18 (45 tot 47), les 20 (50 en 51); echo-oefeningen, klapduetten en duetten kan de app niet tonen.

## 2026-12-13 (sessie 2): balk met de speelvolgorde weg

### Doel
David: de rij met de maattelling onder "Hoe ging het?" is dubbel met de maatnummers boven elke maat en neemt een hele regel in.

### Wat
1. De balk (`#strip`, `renderStrip`) is weg uit de app. De functies die hij nog had, zitten elders: de maat die speelt licht op via haar maatnummer, en een eigen zin maak je door twee keer op een maat in de partituur te tikken.
2. De beginmaat van een eigen zin krijgt een gestippeld kader tot de tweede tik (`ScoreView.setTapMeasure`), want zonder balk zag je niet waar je was.
3. **Bug die daardoor zichtbaar werd:** een tik op een maat trof alleen getekende pixels. Het midden van een holle nootkop (halve noot) en de lege plekken in een maat reageerden niet; de balk compenseerde dat. Nu is de hele maat aantikbaar (`pointer-events: bounding-box` op `g.measure`).
4. Test `beats.mjs` aangepast: eigen zinnen door op nootkoppen te tikken (met de muis, Playwright telt een klik op een svg-groep niet als treffer), het kader gecontroleerd, de lopende maat komt uit het oplichtende maatnummer.

### Resultaat
Typecheck OK; `beats.mjs`, `layers.mjs`, `week.mjs`, `phone.mjs` slagen. Gecommit, gepusht en gedeployd.

## 2026-12-13 (sessie 2, V2 gestart): lagen Articulatie en Dynamiek

### Doel
Davids vraag wat de volgende stap is, zolang de PDF-scan er niet is. Gekozen (SPEC §4.3, V2): de laag articulatie en dynamiek, omdat de taiga (les 19) juist daarom moeilijk is: bogen, p, mf, f, rit. en de fermate.

### Wat
1. **Laag Articulatie** (checkbox in de rij Lagen): legatobogen groen en dikker, staccato-, accent- en tenutotekens roze, het verlengpunt van een gepunteerde noot violet met een ring. De kleuren komen van css-klassen `artic` en `dynam` op `#score`; de ringen tekent `drawDotRings` in `beats.ts`.
2. **Laag Dynamiek:** p, mf en f groot (cursief, Times) in een eigen rij onder de notenbalk en boven de tellen, groen (zacht) tot rood (luid); Verovio's kleine tekens worden verborgen. Een band met dezelfde kleur achter de noten loopt van de ene aanwijzing tot de volgende, door maten en regels heen (`drawDynamics`), fill-opacity 0,10 + 0,20 × niveau. De band volgt de gedrukte aanwijzingen (de eerste keer door het stuk). cresc., dim. en rit. zitten nog niet als aparte gegevens in de inhoud.
3. **Trompetklank volgt de dynamiek sterker:** piek 0,07 + 0,40 × niveau (vroeger 0,12 + 0,28), dus p ongeveer half zo luid als f. Het geluid zelf is niet beluisterd (alleen in headless Chromium getest).
4. **Legenda** onder de laatste notenbalkregel, als svg-tekst met kleurvlakjes (`drawLegend`). Eerst stond ze als rij boven de partituur; dan schoof de notenbalk 25 px op bij aanzetten van de laag, en dat mag niet.
5. De rij van de grote dynamiektekens kreeg meer hoogte (2,6 regelafstanden): de descender van de "p" raakte de tellenrij.
6. **Na Davids kijk:** bij aanzetten van Dynamiek schoven de tellenrij en de legenda naar onderen, want de grote letters kregen een rij boven de tellen. Nu staat alles onder de tellen op een vaste plaats: dynamiekletters, legenda Articulatie, legenda Dynamiek. De rij van de letters blijft vrij zolang een van beide lagen aanstaat, dus er verspringt niets.
7. Test `app/.tests/layers.mjs` (nieuw): lagen uit, taiga p f mf, band vanaf maat 4, luider is donkerder, geen overlap met de tellen, bogen, ringen, staccato bij Carmen, beide uit, ritmelaag, en: tellenrij en legendaregel op dezelfde hoogte met Dynamiek aan en uit.

### Resultaat
Typecheck OK; `layers.mjs`, `beats.mjs`, `week.mjs`, `phone.mjs` slagen; `npm run build` OK. Op verzoek van David direct gecommit, gepusht en gedeployd.

### Notes / follow-ups
- Onderweg een typefout in mijn testscript ("van-de-carmen") gaf een paginefout; dat lag niet aan de app. De echte id is `094-melodie-van-carmen`.
- `openPiece()` met een onbekende id geeft een onafgevangen fout (fetch van `content/deel1/.json`); kan alleen in de console voorkomen, niet via de bediening.

## 2026-12-13 (beslissing, geen codewijziging): sync tussen toestellen via de eigen site

David zag dat "× geoefend" op zijn laptop (14) en tablet (22) verschilt. Dat klopt: de voortgang, het weekplan en de eigen zinnen staan per toestel in `localStorage`; samen is het 36. "× geoefend" telt elke herhaling van de lus, niet elke oefenbeurt.

**Beslissing:** synchroniseren via de eigen site (PHP-script op de LWS-hosting, achter dezelfde login, per account), in plaats van een aparte server. David: "als dat pas in een latere fase is gepland, wacht daar dan op." Het blijft dus in fase 3 (V2). Vastgelegd in SPEC §4.13, §6 en §9, en in CLAUDE.md. Werkwijze vanaf nu: na elke wijziging direct committen, pushen en deployen zonder het te vragen (opdracht van David).

## 2026-12-13 (sessie 2, derde ronde op de tablet): aftellen uit het boek, grotere cijfers, laag Maatnummers

### Doel
Davids kijk op de tablet: de maatnummers waren moeilijk zichtbaar en niet af te zetten, de telcijfers te klein, er was geen aftelling meer te horen, en bij "met &" staan streepjes in plaats van "&".

### Wat
1. **Aftellen volgt het boek.** De wijziging "opmaat als volle maat" (tellen 1 en 2 stil, 3 en 4 met de opmaatnoten, de track begon pas bij de opmaat) was een verkeerde lezing van "kwartrust kwartrust tik tik" en is teruggedraaid. David: "Volg het boek; dus voor dit nummer: half half kwart kwart si si-mol." Nu: bij de boek-track de aftelling van de opname (Carmen 6 tikken "1 2 3 4 | 1 2", taiga 2 maten), zonder track dezelfde lengte uit de tijdskaart (`Player.bookCountIn()`), altijd hoorbaar, ook met de maattik uit. De kop telt mee met een spleet per maat.
2. **Laag Maatnummers** in de rij Lagen (aan/uit), en de cijfers ongeveer zo groot als de vingerzetting. Verovio's eigen maatnummer aan het begin van elke regel is verborgen (stond dubbel).
3. **Telcijfers ongeveer 45 % groter** (tel 1 50 %), met een grotere oplichtcirkel.
4. **"met &":** de halve tellen tonen een "&" in plaats van een streepje.
5. **Nieuwe versie verschijnt betrouwbaar** (David zag na de vorige deploy met Ctrl-Shift-R eerst nog de oude versie): de server stuurde geen cache-regels mee, dus de browser en de service worker mochten `index.html` uit het geheugen blijven gebruiken. Nu `Cache-Control: no-cache` voor html, json, musicxml, het manifest en `sw.js` (`deploy/htaccess`), en de service worker haalt die bestanden altijd op met `cache: 'no-cache'`. Hij bewaart de startpagina ook alleen als het echt de app is, niet een fout- of verificatiepagina van de hoster. Een al geïnstalleerde oude service worker doet één keer mee als tussenstap: vanaf de tweede opening is alles weer vers.
6. **Na Davids kijk (vierde ronde):** het maatnummer van een maat waar een volta begint (Carmen 8 en 9) raakte de volta en het cijfer ervan. Het nummer past nu in de ruimte tussen volta en notenbalk, iets kleiner als het moet. En het aftellen klonk dubbel bij de boek-track: ik had onze eigen maattik standaard op de tikken van de opname gelegd. Die eigen tik komt alleen nog als Maat aanstaat; anders hoor je enkel de tikken van de opname.
7. Test `beats.mjs`: aftellen "1 2 3 4 | 1 2" met de noten pas daarna, laag Maatnummers aan/uit, "&" op alle halve tellen, maatnummer vrij van de volta. `offline.mjs` slaagt met de aangepaste service worker.

## 2026-12-13 (sessie 2): zichtbare tellen op de notenbalk

### Doel
Verder bouwen zonder de PDF-scan (nog niet op de fileshare). Gekozen: het bovenste backlog-item dat David zelf vroeg, de zichtbare metronoomtikken (SPEC §4.4).

### Wat
1. **`app/src/beats.ts` (nieuw):** `BeatLayer` tekent onder elke notenbalkregel per maat een markering per tel (streepje + nummer, tel 1 groter en blauw). De x-positie komt van de nootkoppen en rusten in de Verovio-SVG; valt een tel tussen twee elementen, dan wordt de plaats ertussen verdeeld. `CountView` toont "Tel 1 2 3" in de kop bij het aftellen zonder track. `indexRests` geeft elke rust een id en een positie.
2. **Schakelaar "Tellen op de notenbalk"** bij Opties: Uit / 1 2 3 / 1 & 2 &. Staat los van het geluid (maattik mag uit staan).
3. **Oplichten:** `Player.clock()` is nu de gemeenschappelijke klok van de cursor en de tellen (met correctie voor de uitgangslatentie van de AudioContext). `Player.visTicks` somt de tikken van de lopende zin op, inclusief het aftellen. De tel die klinkt krijgt een blauwe cirkel; met "Ritme" aan krijgt de noot een oranje ring (met witte tussenruimte, zodat hij ook op een oranje noot zichtbaar is).
4. **Aftellen:** bij de boek-track is dat de echte maat vóór de zin, die licht op in de partituur. Zonder track (trompetklank of stil) telt de kop "Tel 1 2 3 4"; de labels van de maattellen bij een opmaat waren fout ("1 2 1 2") en zijn gecorrigeerd.
5. **Intro-rustmaten** ("Intro 4") worden met de telling aan als losse rustmaten getoond, elk met 1 2 3. Met de telling uit blijft het één teken.
6. **Test:** `app/.tests/beats.mjs`: één marker per tel per maat (beide stukken), tellen lopen synchroon met de cursormaat, "&" na de halve tel, ring bij de aanslag, aftellen in de kop, aftellen op de maat vóór de zin bij de track, gedimd buiten de zin, laag weg bij Uit.

### Resultaat
Typecheck OK; `beats.mjs`, `week.mjs`, `phone.mjs` en `offline.mjs` (tegen `vite preview`) slagen. `npm run build` OK.

### Notes / follow-ups
- Gecommit en gedeployd samen met de opvolgende sessie (zie boven).
- Op de tablet nog niet bekeken door David: grootte van de cijfers en de afstand tot de notenbalk (met notennamen eronder staat de rij lager). Aan te passen in `marker()` in `beats.ts`.
- De dev-server op 5180 draait nog (van sessie 1). Een achtergebleven `vite preview` op poort 4173 is tijdens de test gestopt.

## 2026-12-13 (sessie 2, fix na kijken op de tablet): notenbalk verspringt niet, geen dubbele telling

### Doel
Davids controle van de telling: bij aanzetten van Tellen schoof de notenbalk een eind naar beneden, en in de ritmelaag stond de telling dubbel.

### Wat

Opmerkingen van David na de tweede kijk op de tablet: vingerzetting afzetten, en de maatnummers boven de notenbalk in plaats van alleen in de balk onder de instellingen.
1. **Notenbalk verspringt niet:** de tellenrij maakte de SVG 378 px hoger in plaats van ca. 18 px (de regelafstand in SVG-eenheden werd als pixels opgeteld), en de tekening wordt in een hogere SVG gecentreerd. Nu: omgerekend naar pixels via de werkelijke schaal, en de binnenste SVG krijgt `preserveAspectRatio="xMidYMin"` zodat de tekening bovenaan blijft. De notenbalk staat bij Tellen aan en uit op dezelfde hoogte.
2. **Geen dubbele telling in de ritmelaag:** de geschreven telling "1 & 2 &" onder de noten vervalt als Tellen aan staat; de laag toont dan in de ritmelaag altijd de "&"-markeringen, met een kleine "&" als tekst.
3. **Maatnummers boven de notenbalk** (gevraagd door David): het nummer van elke maat staat nu boven het begin van die maat in de partituur ("0" voor de opmaat, "i" voor de intro-maten), altijd, ook met Tellen uit. Het nummer van de maat die speelt licht op; de maten van een gekozen zin krijgen een lichte achtergrond. Verovio's eigen maatnummers leverden hier alleen lege tekst op, dus de laag tekent ze zelf (`drawNumbers` in `beats.ts`). De balk met de speelvolgorde onder de instellingen blijft staan, want die toont ook de herhalingen, volta's en sprongen.
4. **Vingerzetting is al een laag:** schakelaar in de rij Lagen, hernoemd naar "Vingers: uit / Moeilijke / Alle". "Vingers: uit" haalt alle vingerzettingen weg; de kleur van de gemarkeerde noten blijft.
5. De tekening in de SVG wordt altijd bovenaan vastgezet (`xMidYMin`), zodat ook andere lagen de balk niet laten verspringen.
6. Test `beats.mjs`: hoogte van de notenbalk gelijk bij aan/uit, in de ritmelaag geen tel-tekst als Tellen aan staat, maatnummers op de goede plaats en oplichtend, "Vingers: uit" verwijdert de vingerzettingen.

## 2026-12-13 (sessie 2, vervolg): rusten licht op, opmaat als volle maat, Tellen als laag

### Doel
Opmerkingen van David na de zichtbare tellen: rusten lichten nog niet op, een opmaat aan het begin van het stuk moet als een volle maat geteld worden ("kwartrust kwartrust tik tik"), en de tellen moeten een gewone laag zijn naast Ritme en Notennamen.

### Wat

Opmerkingen van David na de tweede kijk op de tablet: vingerzetting afzetten, en de maatnummers boven de notenbalk in plaats van alleen in de balk onder de instellingen.
1. **Rusten licht op:** `readRests` (was `indexRests`) leest elke rust uit de MusicXML met id, positie en duur en zet ze in `piece.rests`; de tijdlijn krijgt `rests`; de cursor kiest de laatst begonnen noot of rust. Geldt ook voor hele-maat-rusten (`g.mRest`) en de intro-rustmaten van de taiga.
2. **Opmaat als volle maat** (`Player`): bij een slice die op maat 0 begint en een opmaat heeft, is het aftellen de opmaat zelf: de ontbrekende tellen zijn stil (trompetklank) of de track start pas na een stille inleiding (`beginTrack`, `trackStartAt`); de eigen aftelling van de opname wordt overgeslagen. De tikken op de opmaatbeaten klinken ook met de maattik uit (`TickEvent.countIn`). De kop toont "Tel – – 3 4" (`VisTick.countIndex`, `rest`). Stukken zonder opmaat (taiga) tellen onveranderd.
3. **Laag Tellen:** checkbox "Tellen" en "met &" in de rij Lagen, in plaats van de schakelaar bij Opties.
4. **Bugfix onderweg:** de positie van een rust stond op 1/divisions van de juiste plaats (cursor te vroeg, ankers van de tellenlaag fout).
5. **Test** `beats.mjs` uitgebreid: opmaat-telling (kop en partituur), kwarttrust precies op tel 2, intro-rustmaten, laag aan/uit.

### Resultaat
Typecheck OK; `beats.mjs`, `week.mjs`, `phone.mjs` en `offline.mjs` slagen; `npm run build` OK. Getest in headless Chromium, niet op de tablet.

### Resultaat live
Op verzoek van David gecommit en gedeployd (`tools/deploy.sh --no-audio`, mp3's ongewijzigd). Gecontroleerd op https://www.steeman.be/trompet/: zonder login en met fout wachtwoord 401, met de accounts 200, geen paginefouten, laag Tellen aan, aftellen "Tel – – 3 4" met de noten van de opmaat op tel 3 en 4. Niet gepusht naar GitHub (niet gevraagd).

### Notes / follow-ups
- Interpretatie om te bevestigen door David: bij "kwartrust kwartrust tik tik" vallen de tikken 3 en 4 samen met de opmaatnoten; de opmaat komt dus niet ná de telmaat.

## 2026-12-13: Spec, prototype les 19, online achter login, weekplanner, lesintro, offline, git

### Doel
Oefen-webapp voor trompet bij *Horen, lezen & spelen, Complete uitgave trompet* (De Haske), voor David en zijn lerares, op Pixel 6, Pixel 7 Pro en Galaxy-tablet (liggend).

### Wat

Opmerkingen van David na de tweede kijk op de tablet: vingerzetting afzetten, en de maatnummers boven de notenbalk in plaats van alleen in de balk onder de instellingen.
1. **Functionele spec via interview** (`SPEC.md` v0.2): content via eigen omzetting naar MusicXML, do-re-mi, twee metronomen (maattik en ritmetik, apart aan/uit, andere toonhoogte), weekplanner (les donderdag, niet spelen; vrijdag tot dinsdag oefenen; woensdagnamiddag generale), zinnen (app stelt voor, gebruiker past aan), vingerzetting boven moeilijke noten (voorteken/nieuw/zelf gemarkeerd), voortgang rood/oranje/groen + tempo, V1 offline. Geen Android-app: web-app volstaat.
2. **Contentpipeline** (`tools/`): compact `.hls`-formaat, `hls2musicxml.py` (naar MusicXML 4.0), `build_content.py` (noten-JSON, speelvolgorde met herhalingen/volta/D.S./coda, zinsvoorstellen, tijdskaart via librosa beat-tracking + handmatige overrides), `headpitch.py` (toonhoogte van nootkoppen op scheve foto's).
3. **Fase 0, les 19:** *Melodie van Carmen* (track 94) en *Melodie van de taiga* (track 95) omgezet vanaf foto's; structuur bevestigd met de audio (taiga: 46 maten speelvolgorde, ♩=92; Carmen ♩≈99).
4. **App** (`app/`, Vite + TypeScript + Verovio 6.4.1, vanilla):
   - Oefenscherm: lagen (ritme op 1 lijn met tellen, notennamen, vingerzetting), metronomen, boek-track vertraagd zonder toonhoogteverandering, trompetsynth, cursor, zinnen + eigen zinnen, tempotrainer, voortgang.
   - Bugfix cursor na de eerste volta (opzoeken per event i.p.v. per noot-id).
   - Bugfix: enkel een onvolledige maat 0 is een opmaat (niet een onvolledige laatste maat).
   - Tab **Vandaag**: `planner.ts` + `today.ts`: huiswerkformulier, plan vrijdag tot woensdag, taak starten met preset (zin, lagen, tempo, bron), afvinken, gemiste dagen inhalen binnen budget (tweede zinsbeurten vallen eerst weg), rood/oranje overdragen.
   - Tab **Les**: `lesson.ts`: nieuwe noten (Verovio-snippet, naam, vingerzetting, ▶), begrippen, woordenlijst, vingerzettingsoverzicht. Data: `content/deel1/lessen.json` (les 17 tot 20).
   - **PWA/offline:** `public/sw.js` (netwerk-eerst voor html/content, cache-eerst voor assets, mp3 met Range-ondersteuning uit cache), manifest (met `crossorigin="use-credentials"` wegens basic auth), iconen, knop "Offline beschikbaar maken".
5. **Online:** https://www.steeman.be/trompet/ via `tools/deploy.sh` (FTP met `~/.netrc`), basic auth (`deploy/htaccess`, accounts per persoon; wachtwoorden in `deploy/accounts.txt`, lokaal). Skill `deploy-website` aangepast om `trompet/` en de root-`.htaccess` uit te sluiten.
6. **Git:** twee repos.

### Resultaat / kernfeiten
| Wat | Waar |
|---|---|
| Publieke repo (app, tools, docs) | https://github.com/steemandavid/HorenLezenSpelen-app (PUBLIC) |
| Private repo (lesmateriaal: .hls, lessen.json, sync, MusicXML, bronfoto's) | https://github.com/steemandavid/HorenLezenSpelen-content (PRIVATE), gekloond als `content/` |
| Live app | https://www.steeman.be/trompet/ (login) |
| AuthUserFile | `/var/www/steeman.be/htdocs/trompet/.htpasswd` (PHP toont `/htdocs/...`, dat werkt niet) |
| Bron-audio | `/mnt/netwerkdrive/Muziekschool/Trompet/Horen, lezen en spelen 1 Trompet/trackNN.mp3` |
| Tests | `app/.tests/{week,phone,offline,online}.mjs` (Playwright) |
| Overdracht naar volgend model | `CLAUDE.md` |

Geverifieerd: typecheck OK; weeksimulatie (gemiste weekend-dagen: ma 18 min, di 17 min, 9 herhalingen geschrapt); offline herladen en boek-track afspelen werkt lokaal en live; login 401 zonder/met fout wachtwoord, 200 met de accounts.

### Notes / follow-ups
- Weekplan, voortgang en eigen zinnen staan in `localStorage` per toestel; synchronisatie is V2.
- De foto's staan ook nog in de lokale map `foto's boek/` (genegeerd door git); een kopie zit in de private repo onder `bron/fotos/`.
- Wacht op de PDF-scan van deel 1: dan Audiveris testen en heel deel 1 omzetten.
- Open vraag: kloppen Carmen en Taiga noot voor noot met het boek?
- Backlog: zichtbare metronoomtikken op de notenbalk (SPEC §4.4), V2-functies, betere trompetklank.
