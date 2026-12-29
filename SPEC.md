# Horen, Lezen & Spelen: oefenapp trompet

**Functioneel specificatiedocument**, versie 0.2 (concept), 2026-12-13. Wijzigingen 0.2: resultaten van fase 0 verwerkt (§2.3, §6, §7).

---

## 1. Doel en context

Een persoonlijke oefenapp om de trompetmethode *Horen, lezen & spelen, Complete uitgave trompet* (De Haske, DHP 1053770-404) te studeren.

Het probleem: latere stukken (bv. *Melodie van de taiga*, les 19, track 95) combineren veel tegelijk: maatsoort, voortekening (3 mollen), ritmes met gepunteerde noten, vingerzettingen, legato/staccato, dynamiek (p, mf, f), rit., fermate en een complex verloop (intro, segno, 1e/2e volta, D.S. al Coda). De app maakt het mogelijk om een stuk **per aspect** (ritme, toonhoogte, vingerzetting, articulatie, dynamiek, verloop) en **per zin** in te studeren, en verdeelt het werk van een les over de week.

- **Gebruiker:** één persoon (strikt persoonlijk gebruik; het boek en de audio zijn aangekocht).
- **Toestellen:** Samsung Galaxy-tablet (hoofdtoestel, liggend op de lessenaar), Google Pixel 6 en Pixel 7 Pro.
- **Taal van de app:** Nederlands.
- **Ritme van de lessen:** les op donderdagnamiddag. Op donderdag wordt niet geoefend (lippen sparen, weinig tijd). Dagelijkse oefentijd ca. 15 tot 20 minuten.

## 2. Bronmateriaal

### 2.1 Boek
- Het boek wordt volledig naar PDF gescand. Versie 1 bevat **enkel deel 1**.
- Het boek is per les opgebouwd. Elke les begint met een **lesbalk** met nieuwe noten en begrippen (bv. les 18: as', es'', Intro, aantal maten rust, syncope, segnoteken, D.S.).
- Soorten oefeningen in het boek (vastgesteld op p. 44 tot 51):

| Type | Voorbeeld | Kenmerk |
|---|---|---|
| Voorbereiding / nieuwe tonen | *Skilift* (les 19), *Oefening met de nieuwe tonen* (les 18) | introductie nieuwe noten |
| Toonladder | *Toonladder met de nieuwe toon* (les 19) | vaak met "noem de notennamen eerst een keer op" |
| Echo-oefening | track 86, 89, 93 | geen notatie in het boek, enkel audio + vragen: gebruikte tonen, maatsoort (3/4 of 4/4), opmaat (ja/nee); in de app uitgeschreven uit de opname (noten verborgen tot je ze vraagt) |
| Klapduet | p. 45, 47, 49 | twee ritmestemmen met telling (1 & 2 &) eronder, soms met opmaat |
| Melodie / stuk | *Melodie van de taiga*, *Café Cappuccino* | met of zonder track |
| Duet | *Op maat gemaakt*, *Let's Go!*, *Swingmars* | twee stemmen op een akkolade |
| Improvisatie | *Tel en bel*, *Power Zone*, *The Rock & The Roll* | "solo"-maten + kader met bruikbare tonen |
| "Zet zelf de komma's" | *Michael, Row the Boat*, *Happy Bicycle* | ademhalingsplaatsen zelf bepalen |
| Mijn eigen stuk | p. 45 | fragmenten zelf ordenen (compositie) |

- **Niet elk stuk heeft een track** (bv. *Vliegeren*, *Bela Bimba*, de duetten).
- Stukken met een track hebben vaak een **intro** met rustmaten ("Intro 3", "Tel: 1 2 3, 2 2 3, 3 2 3").
- Het boek gebruikt **letternamen** (c', es'', cis'); de gebruiker gebruikt **do-re-mi**. De app toont do-re-mi.
- In het boek staan **potloodnotities** (vingerzettingen, kruisjes). Die worden bij het omzetten **genegeerd**.

### 2.2 Audio
- Locatie: `/mnt/netwerkdrive/Muziekschool/Trompet/` (Windows `Z:\Muziekschool\Trompet\`), mappen `Horen, lezen en spelen 1 Trompet` (99 tracks) … `2` (71), `3` (97), `Bonus` (17).
- Bestanden `trackNN.mp3` zonder bruikbare metadata. De koppeling track ↔ stuk komt uit het boek ("Track 95").
- Versie 1: enkel map `1` (deel 1).

### 2.3 Omzetting (eenmalig, tijdens de ontwikkeling)
De inhoud wordt **niet** in de app ingevoerd, maar vooraf door de ontwikkelaar (Claude) omgezet en met de app meegeleverd:

1. PDF → afbeelding per pagina.
2. Per stuk een bronbestand in een compacte tekstnotatie (`.hls`, één maat per regel, zie README), omgezet vanaf de scan. Notenherkenning (Audiveris) wordt op de PDF getest als hulpmiddel. Het `.hls`-bestand blijft de bron, omdat het eenvoudig tegen de scan te controleren is.
3. Controle van elk stuk tegen de scan (noten, ritme, voortekens, articulatie, dynamiek, herhalingen, volta's, segno/coda, fine). Controle op toonhoogte is ook mogelijk via de akkoorden in de track.
4. Metadata per stuk (les, track, pagina, type, nieuwe noten) in de kop van het bronbestand.
5. `build_content.py` maakt MusicXML (canoniek, ook te openen in MuseScore) en per stuk een JSON met noten, **speelvolgorde**, voorgestelde zinnen en, als er een track is, een **tijdskaart**: de starttijd van elke maat in speelvolgorde. Die komt uit beat-tracking, met handmatige correctie voor rit. en fermate.
6. Steekproefsgewijze controle door de gebruiker (afspelen naast het boek).

## 3. Datamodel (functioneel)

- **Les:** deel, lesnummer, paginabereik, nieuwe noten, nieuwe begrippen (met uitleg uit de lesbalk).
- **Stuk:** les, titel, track (optioneel), pagina, type (§2.1), componist, tempo-aanduiding (Moderato, Allegro …), MusicXML, aantal stemmen (1 of 2), bruikbare tonen (improvisatie), boekopdracht ("zet zelf de komma's", "noem de notennamen").
- **Zin:** stuk, beginmaat, eindmaat (in speelvolgorde, zodat een zin ook in een volta of coda kan liggen), naam, voortgang.
- **Audiotijdskaart:** track → lijst (maat in speelvolgorde, starttijd).
- **Vingerzettingstabel:** geschreven noot → ventielen (0, 1, 2, 12, 13, 23, 123), inclusief alternatieven.
- **Gebruikersgegevens:** zinsindeling (aanpassingen), extra gemarkeerde noten, voortgang, weekplan, huiswerk, instellingen.

## 4. Functionaliteit

Prioriteit: **V1** = eerste bruikbare versie, **V2** = tweede fase, **Later** = toekomst, voorzien in het ontwerp.

### 4.1 Bibliotheek en navigatie (V1)
- Kiezen op les, tracknummer en titel; zoeken op titel of tracknummer.
- **Zoekfunctie (gevraagd 2026-12-14, gebouwd):** een zoekvak in de bovenste balk. Typen op (deel van de) titel, bv. "Melodie van de taiga", of op tracknummer, bv. "95", toont de passende stukken (titel, les, track); een tik erop of Enter opent het resultaat in het oefenscherm.
- Filter op oefentype.
- Per les: overzicht van de stukken in boekvolgorde, met voortgangskleur.
- Snel naar het stuk van vandaag via het weekplan (§4.9).
- **Drie delen in de app (besproken met David, 2026-12-16):** het gecombineerde boek (deel 1, 2 en 3) wordt ingescand. Lessen en tracks (de cd's) **nummeren per deel opnieuw** vanaf 1; de bladzijden lopen in de complete uitgave door (deel 2 begint op blz. 61, vastgesteld op de scans van 2026-12-17).
  - **Stukkenlijst voor drie delen: gebouwd (2026-12-18, opdracht van David)**, volgens het voorstel hieronder. Zoeken en een statusfilter tonen een platte lijst over alle delen met "D2 · les 14" bij elk stuk; zonder zoekterm of filter de lijst per deel met de lesrij, enkel de les van het huidige stuk opengeklapt (een lestitel klapt open of dicht).
  - **Voorstel** (gebouwd 2026-12-18), alles binnen dezelfde lijst, geen aparte keuzelijst: (1) bovenaan "Huiswerk deze week" met de stukken uit de weekplanner; (2) een rij *Deel 1 / Deel 2 / Deel 3*, standaard het deel van het huidige stuk; (3) een rij lesnummers om naar een les te springen; (4) enkel de les van het huidige stuk opengeklapt, de andere als kop met het aantal stukken en hoeveel er gekend zijn; (5) zoeken en statusfilter over alle delen, met "D2 · les 14" bij elk resultaat.
  - **Gebouwd (2026-12-17):** de app laadt alle gebouwde delen (`content/delen.json`); stukken van deel 2 en 3 hebben `d2-`/`d3-` vooraan in hun id (deel 1 houdt zijn id's), eigen mappen `content/deelN/` en `audio/deelN/`. Intern dragen les- en tracknummers het deel in de honderdtallen (deel 2 les 3 = 103, `app/src/deel.ts`), zodat de bewaarde weekplannen van deel 1 geldig blijven; op het scherm staat "D2 · les 3" en het tracknummer zoals in het boek. De weekplanner gaat na de laatste les van een deel naar de eerste les van het volgende.
  - **Wel nodig vóór het eerste stuk van deel 2 in de app** (los van de lijst, intussen gebouwd, zie hierboven), omdat de nummers per deel opnieuw beginnen: het deel moet mee in de id van een stuk (nu `095-melodie-van-de-taiga`, dan bv. `d2-095-...`), want de id is ook de sleutel van de opgeslagen gegevens (`hls:<id>`: status, zinnen, statistiek, gesynchroniseerd) en van de taken in de weekplanner. Bestaande stukken van deel 1 behouden hun id (of krijgen een omzetting van de gegevens). Verder: de app laadt nu één deel (`DEEL` in `main.ts`), `lessen.json` en de weekplanner kennen enkel een lesnummer (moet deel + les worden), en de lijst, het zoeken en de tab Les tonen het deel waar dat nodig is.

### 4.2 Partituurweergave (V1)
- Weergave van het stuk als notenschrift, geoptimaliseerd voor tablet in liggende stand (grote noten, schermvullend, scherm blijft aan). Op de telefoon ook bruikbaar.
- Meelopende cursor tijdens het afspelen, die bij herhalingen en sprongen mee springt. Rusten (ook hele-maat-rusten en de intro-rustmaten) lichten net zo lang op als ze duren (2026-12-13).
- **Maatnummer boven elke maat** (2026-12-13), op het begin van de maat: "0" voor een opmaat, "i" voor intro-maten. Bij een maat waar een volta begint staat het nummer in de ruimte tussen de volta en de notenbalk (desnoods iets kleiner), los van het cijfer van de volta. Het nummer van de maat die speelt licht op; de maten van een gekozen zin hebben een lichte achtergrond. Altijd aan.
- **Eigen zin:** in de partituur van de begin- naar de eindmaat slepen (sinds 2026-12-16; vroeger twee tikken), of in de maatnummering twee keer tikken (begin en eind); de beginmaat krijgt dan een gestippeld kader tot de tweede tik (enkel bij twee tikken; bij slepen tonen de grijze maten de zin, zonder kader, 2026-12-16). De hele maat is aantikbaar, ook tussen de noten en in een holle nootkop (`pointer-events: bounding-box` op de maat). De balk met de speelvolgorde (nummers van de maten in speelvolgorde, tikbaar voor een eigen zin, de maat die speelt licht op) staat onder de opties; hij was op 2026-12-13 even weggehaald en kwam op 2026-12-14 op verzoek van David terug.
- **Tikken op een maat = afspelen vanaf die maat; slepen over maten = een eigen zin** (gebouwd 2026-12-16, opdracht van David). Slepen over het hele stuk (van de eerste tot de laatste gespeelde maat, of over alle maten) kiest **Hele stuk**. Tik in de gekozen zin: speelt vanaf die maat tot het einde van de zin; tik erbuiten: het hele stuk wordt gekozen en speelt vanaf die maat. Tijdens het slepen lichten de maten van de zin op; de zin komt bij de eigen zinnen (groepje Zin). Slepen gaat zijwaarts beginnen (op en neer scrolt de partituur; `touch-action: pan-y pinch-zoom`), daarna mag de vinger ook naar een volgende regel. Een tik wordt bij het loslaten afgehandeld (op een aanraakscherm stuurt de browser niet altijd een klik).
- Notennamen in do-re-mi (do, re, mi, fa, sol, la, si; met kruis/mol: fa♯, sib, mib …), optioneel onder de noten. **Schrijfwijze kiesbaar (2026-12-18):** Lagen > Notennamen, "do re mi" (Belgisch, standaard) of "c d e" (internationaal: c, d, e, f, g, a, b, met ♯/♭). Geldt overal in de app (partituur, tab Les, quiz, solo-editor), bewaard per account (`hls:notation`, gesynchroniseerd).

### 4.3 Lagen (V1: ritme, toonhoogte, vingers; V2: articulatie, dynamiek)
De lagen zijn **vrije schakelaars** die de gebruiker in elke combinatie aan- en uitzet.

| Laag | Weergave | Afspelen |
|---|---|---|
| **Ritme** | noten zonder toonhoogte (slash/ritmenotatie op één lijn), telling eronder (1 & 2 &), gepunteerde noten en syncopen uitgelicht | ritmetik op één toon |
| **Toonhoogte** | normale notatie | trompetklank in het juiste ritme |
| **Vingerzetting** | ventielcijfers boven de noot + kleur voor gemarkeerde noten | ongewijzigd |
| **Articulatie** (V2) | legatobogen en staccato's in kleur uitgelicht; staccato-punt en verlengingspunt (gepunteerde noot) duidelijk verschillend | afspelen volgt articulatie |
| **Dynamiek** (V2) | p/mp/mf/f en cresc./decresc. groot en in kleur + kleurband onder de notenbalk (licht = zacht, donker = luid) | gegenereerde klank volgt de dynamiek |
| **Verloop** | zie §4.6 | |

**Articulatie en dynamiek (V2, gebouwd 2026-12-13):** twee lagen in de rij Lagen, die ook in de ritmelaag werken.
- **Articulatie:** legatobogen groen en dikker; staccato-, accent- en tenutotekens roze; het punt dat een noot verlengt (gepunteerde noot) violet met een ring erom, zodat het niet voor een staccatopunt door kan gaan.
- **Dynamiek:** p, mf en f groot in een eigen rij onder de tellen (zonder Tellen: direct onder de noten), groen voor zacht tot rood voor luid; de kleine tekens van Verovio verdwijnen dan. Achter de noten loopt een band in dezelfde kleur van de ene aanwijzing tot de volgende, door maten en regels heen: lichtere band is zachter, donkere band luider. De band volgt de aanwijzingen zoals ze gedrukt staan (de eerste keer door het stuk). cresc., dim. en rit. zijn nog niet als aparte gegevens in de inhoud en komen later.
- **Klank:** de trompetklank volgde de dynamiek al; sinds 2026-12-13 klinkt p ongeveer half zo luid als f. Bij de boek-track komt het volume uiteraard uit de opname.
- Onder de tellen staat alles op een vaste plaats, in deze volgorde: dynamiekletters, legenda Articulatie, legenda Dynamiek. De rij van de letters blijft vrij zolang een van beide lagen aanstaat. Zo verspringt er niets (notenbalk, tellen, legenda) als je een van de lagen aan- of uitzet. De legenda staat onder de laatste notenbalkregel.

**Vingerzetting: welke noten worden gemarkeerd:**
De vingerzetting is zelf een laag met drie standen in de rij Lagen: **Vingers: uit / Moeilijke / Alle**. "Uit" haalt alle vingerzettingen weg; de kleur van gemarkeerde noten blijft.

**Vingerzetting: welke noten worden gemarkeerd:**
- alle noten met ♯ of ♭, ook die uit de **voortekening** (bv. mib in een stuk met 3 mollen);
- de **nieuwe noten van de les** (uit de lesbalk);
- noten die de gebruiker **zelf aanduidt** (per noot of per toonsoort-noot, bv. "alle sib in dit stuk"); ook zelf iets weghalen kan.

### 4.4 Afspelen en metronomen (V1)
- **Gegenereerde klank:** trompetklank, **klinkende toonhoogte** (Bes-trompet: een grote seconde lager dan geschreven), zodat ze klopt met de boek-tracks.
- **Twee metronomen**, elk apart aan/uit en met eigen volume, met **verschillende toonhoogtes** zodat ze samen te onderscheiden zijn:
  1. **Maattik:** tikt de tellen van de maat, met accent op tel 1.
  2. **Ritmetik:** tikt het ritme van de noten zelf.
- **Tijdskaarten opnieuw gemeten (2026-12-29):** van alle stukken met een track zijn het aantal afteltikken, het begin van maat 1 en het tempo uit de opname gemeten (`tools/syncfit.py`, README "Tijdskaarten"). De gegenereerde trompet volgt de tijdskaart maat per maat, en rekent het tempo in kwartnoten: in 6/8, 3/8, 7/8 en 2/2 speelde ze zonder track vroeger twee keer te snel of te traag. De track loopt bij elk tempo op dezelfde klok als de klikken en de trompet, met een eigen tempoverandering die de aanslagen op hun plaats houdt; een herhaalde zin loopt zonder hapering door in de maat.
- **Inleidend aftellen:** 1 of 2 maten (instelbaar); intro-rustmaten uit het boek worden zichtbaar meegeteld ("Tel: 1 2 3, 2 2 3, 3 2 3"). **Gebouwd 2026-12-16:** keuze **Aftellen** in het groepje Metronoom: *Zoals het boek* (standaard, de regel hieronder), *1 maat* of *2 maten*. Zonder boek-track telt de app zoveel volle maten af, plus de tellen die een opmaat mist (Carmen, 2 maten: "1 2 3 4 | 1 2 3 4 | 1 2"). Met de boek-track vanaf het begin blijft het altijd het aftellen van de opname; vóór een zin speelt de app 1 of 2 maten van de opname vooraf, die oplichten in de partituur. De keuze wordt bewaard (ook op andere toestellen). Test `app/.tests/countin.mjs`.
- Bronnen: gegenereerde klank, boek-track (§4.5) of enkel metronoom(en), elk te combineren. **Gebouwd 2026-12-14:** twee losse schakelaars **Boek-track** en **Trompet**, samen aan te zetten: dan speelt de opname en klinkt de trompet van de app mee op de klok van de opname (de begeleiding en de trompet samen, zoals het stuk moet klinken). Beide uit = stil (enkel metronomen). De keuze "beide" wordt bewaard.
- **Zichtbare tellen** (V2, **gebouwd 2026-12-13**; gevraagd door David): tijdens het afspelen (boek-track of trompetklank) worden de metronoomtikken ook **op de notenbalk getoond**. Zie "Gebouwd" onderaan dit punt. Zo zie je waar de tellen vallen: op een noot, tussen twee noten, of midden in een lange of gepunteerde noot.
  - **Telstreepjes:** onder (of boven) de notenbalk een rij markeringen op de juiste horizontale plaats per tel, met het telnummer (1, 2, 3 …). Tel 1 is groter of in accentkleur. Desgewenst ook de tussentellen ("&") kleiner.
  - **Oplichten op het moment zelf:** de markering van de tel die nu klinkt, licht op, synchroon met de maattik (zelfde kleur als de maattik). De ritmetik krijgt een eigen kleur bij de nootkop (die van de ritmemetronoom), zodat je bv. ziet dat tel 2 *in* een gepunteerde kwartnoot valt.
  - **Plaats tussen noten:** valt een tel niet samen met een nootbegin, dan wordt de x-positie geïnterpoleerd tussen de omliggende noten of rusten in die maat. Bij een lange noot (halve, gepunteerde) verdelen de tellen de ruimte tot de volgende noot.
  - **Aan/uit:** werkt los van het geluid. Ook bij uitgeschakelde maattik kun je de tellen alleen visueel tonen ("stille metronoom").
  - **Technisch:** per maat de x-posities van noten en rusten uit de Verovio-SVG lezen (rusten krijgen in `score.ts` een id en een positie), een eigen SVG-laag met telmarkeringen tekenen, en die laten oplichten vanuit dezelfde klok als de cursor.
  - **Gebouwd (2026-12-13):** `app/src/beats.ts`. Onder elke notenbalkregel een rij met per maat een markering per tel (streepje met nummer, tel 1 groter en in de kleur van de maattik), op de hoogte van de noot of rust, of ertussen. Laag **Tellen** in de rij Lagen (naast Ritme en Notennamen, ook te combineren met die lagen), met "met &" voor de halve tellen (klein streepje). Werkt los van het geluid: ook met de maattik uit staan de tellen er en lichten ze op.
    - Oplichten: de tel die nu klinkt krijgt een blauwe cirkel, vanuit dezelfde klok als de cursor (boek-track, trompetklank of alleen metronoom). Ritmetik aan = een oranje ring rond de nootkop op het moment van de aanslag.
    - Aftellen: bij de boek-track is dat de echte maat vóór de zin, en die licht op in de partituur. Zonder track (trompetklank of stil) telt de kop van het scherm "Tel 1 2 3 4" mee.
    - **Aftellen volgt het boek** (regel van David, 2026-12-13). Bij de boek-track is het de aftelling van de opname, zoals in het boek gedrukt: Carmen telt "half half kwart kwart", dus 6 tikken ("Tel 1 2 3 4 | 1 2") vóór de opmaatnoten si, sib; de taiga telt 2 maten ("Tel 1 2 3 | 1 2 3") vóór de 4 intro-maten. Zonder track (trompetklank of stil) gebruikt de app dezelfde lengte uit de tijdskaart, anders één maat plus de ontbrekende tellen van een opmaat. Het aftellen is altijd hoorbaar, ook met de maattik uit; bij de boek-track zijn het enkel de tikken van de opname, en komt onze maattik er alleen bij als Maat aanstaat (altijd erbij klonk dubbel). Bij een zin die niet aan het begin begint, is het aftellen de echte maat vóór de zin. (Een eerdere versie telde de opmaat als "rust rust tik tik" met de noten op 3 en 4; dat was een verkeerde lezing en is teruggedraaid.)
    - Lagen in de rij Lagen: Ritme, Notennamen, Tellen, "met &", Maatnummers, Vingers. De cijfers van de tellen en de maatnummers zijn op 2026-12-13 groter gezet na Davids kijk op de tablet.
    - Intro-rustmaten (bv. "Intro 4" bij de taiga) worden met de telling aan als vier losse rustmaten getoond, elk met 1 2 3, zodat je ze ziet meetellen. Met de telling uit blijft het één teken.
    - Buiten een gekozen zin staan de tellen gedimd; de tel waarop wordt afgeteld niet.
    - In de ritmelaag vervalt de geschreven telling "1 & 2 &" onder de noten als Tellen aan staat; de laag toont daar altijd de "&"-markeringen (met een kleine "&"). Aan- en uitzetten van Tellen mag de notenbalk niet laten verspringen (fix 2026-12-13).
    - Test: `app/.tests/beats.mjs` (tegen de dev-server).

### 4.5 Boek-audio gesynchroniseerd (V1)
- De originele track speelt af met de meelopende cursor op de partituur.
- Een zin afspelen = het juiste fragment uit de track, in een lus.
- **Vertragen zonder toonhoogteverandering** (bv. 50 tot 100%).
- Bij een zin in de track: optioneel 1 maat aftellen met de maattik voor het fragment start.

### 4.6 Verloop van het stuk (V1: cursor; V2: rest)
- **Meelopende cursor** (V1) die herhalingen, volta's, D.C./D.S., Fine en Coda volgt, met de aanduiding "ronde 1/2".
- **Pijlen op de partituur** (V2, **gebouwd 2026-12-16**): waar de speelvolgorde springt, staat aan het eind van de maat die je verlaat een genummerd label ("1 ↩" terug, "2 ↪" vooruit) en aan het begin van de maat waar je verdergaat hetzelfde nummer ("▸1"). Kleur naar de soort sprong: herhaling blauw, volta groen, D.C./D.S. paars, Coda oranje. Een label schuift opzij of iets omhoog als er al iets staat (vingerzetting, segno, "D.S. al Coda", noten); de overlappingstest controleert dat.
- **Uitgerolde versie** (V2, gebouwd 2026-12-15): optie **Uitgeklapt** onder Weergave: alle maten in speelvolgorde achter elkaar, zonder herhalingstekens, volta's of sprongen; een klein opschrift toont waar het boek herhaalt of springt ("herhaling", "volta 2", "na D.S.", "Coda"), de maatnummers blijven die van het boek. Zinnen, tijdskaart, statistiek en weekplanner blijven werken (de volgorde-index is dezelfde). Voorspellend meescrollen werkt ook uitgeklapt. Tijdens het bewerken van een solo toont de app de partituur van het boek.
- **Schematisch overzicht** (V2, **gebouwd 2026-12-16**): blokjesschema boven de maatnummers, bv. Melodie van de taiga: *Intro → A 1–8 → herhaling → A′ 1–7 → volta → B 9–17 → herhaling → B′ 10–17 → D.S. → A′ 1–7 → Coda → C 18–20*. Een blok is een stuk van de speelvolgorde zonder sprong; dezelfde maten krijgen dezelfde letter, een deel ervan een accent (A′). Tikken op een blok speelt vanaf daar (binnen de gekozen zin tot het einde ervan, anders het hele stuk); het blok dat speelt licht op. Pijlen en schema staan samen aan of uit met **Verloop** onder Weergave (standaard aan) en verschijnen enkel bij stukken met een herhaling of sprong; uitgeklapt zijn er geen sprongen. `app/src/flow.ts`, de labels in `beats.ts` (`drawJumps`). Test `app/.tests/flow.mjs`.

### 4.7 Zinnen (V1)
- De app **stelt zinnen voor** op basis van komma's (ademhaling), herhalingstekens en volta's, met standaard 2 tot 4 maten.
- De gebruiker kan zinnen **aanpassen, splitsen, samenvoegen en een naam geven**.
- Een zin oefenen: in een lus, met alle lagen, metronomen en de tempotrainer.
- **Gebouwd (2026-12-15, keuze van David):** in het oefenscherm staan enkel "Hele stuk" en de eigen zinnen (slepen over de maten, of twee tikken in de maatnummering); de voorgestelde zinnen zijn er niet meer zichtbaar (de weekplanner gebruikt ze nog). Een eigen zin herhaalt **zonder aftellen**. **Gewijzigd 2026-12-16 (David: geen tijd om van de play-knop naar de trompet te gaan):** het aftellen volgt ook bij een eigen zin de instelling (Aftellen aan/uit, lengte bij Metronoom); de zin telt af vóór de eerste keer, de herhalingen volgen zonder aftellen. Met de boek-track zijn dat de maten vóór de zin; zijn die te kort (een zin vanaf maat 1 na een opmaat), dan vult het aftellen van de opname aan tot de gekozen lengte. Het hele stuk telt elke keer af. De tempotrainer (Gelukt/Nog niet) is weg: David zet het tempo zelf.
- **Ketenen:** zin 1, dan zin 1+2, dan zin 1+2+3 … (stukken aan elkaar rijgen).

### 4.8 Tempotrainer (V1)
- Starttempo instelbaar (standaard 60% van het boektempo of van de track).
- Na een geslaagde herhaling tikt de gebruiker op **"gelukt"** en gaat het tempo +5% omhoog (stap instelbaar), tot 100%.
- Bij "niet gelukt" blijft het tempo gelijk; na 2 keer na elkaar niet gelukt gaat het eventueel −5%.
- Daarnaast kan het tempo handmatig worden ingesteld.
- Het hoogst gehaalde tempo wordt per zin en per stuk bewaard.

### 4.9 Weekplanner (V1)
**Lesdatum (2026-12-16, vraag van David):** bij het huiswerk vul je de datum in van de les die je **net gehad** hebt; de week begint de dag erna en loopt tot de dag vóór de volgende les. Een datum in de toekomst wordt geweigerd. Een plan dat met de datum van de volgende les werd ingevoerd, toont een waarschuwing met een knop om de week te verplaatsen (de taken blijven). De lesdag hoeft geen donderdag te zijn: de planner neemt de weekdag van de ingevulde les (het voorstel volgt de vorige les). Dagen vóór het invoeren of verplaatsen tellen niet als gemist (`startedOn`).
**Weekritme:**

| Dag | Inhoud |
|---|---|
| **Donderdag** | les; **niet oefenen**. Na de les: huiswerk invoeren (zie onder) en de nieuwe week laten plannen. |
| **Vrijdag** | lesintroductie (nieuwe noten en begrippen, §4.10), voorbereidende oefeningen, ritme van de nieuwe stukken (ritmelaag, klapduet) |
| **Zaterdag t/m dinsdag** | stukken per zin: eerst de moeilijkste zinnen, lagen opbouwen, tempo opdrijven; zinnen ketenen |
| **Woensdagnamiddag** | **generale repetitie:** alle stukken volledig doorspelen op tempo, met de boek-track waar die bestaat |

- **Budget:** ca. 15 tot 20 minuten per dag (instelbaar). De planner schat de duur per onderdeel en verdeelt de oefenstof zo dat elke dag binnen het budget past.
- **Huiswerk van de leraar:** na de les op donderdag geeft de gebruiker in wat opgegeven is (les, welke stukken/tracks, vrije notitie zoals "let op legato in maat 7 tot 8"). De planner gebruikt die selectie in plaats van de volledige les. De notitie verschijnt bij het betrokken stuk.
- **Echo-oefeningen en opdrachten** (2026-12-16, wens van David): de echo-oefeningen van de les staan in het huiswerkformulier (aangevinkt) en worden een taak "Echo-oefening (track N)" (4 min); een stuk waarbij het boek een opdracht geeft (`exercise: notennamen` of `kommas`) krijgt een taak "notennamen benoemen" of "komma's zetten" (3 min). Beide vanaf zaterdag, vóór de zinnen; Start opent de echo-oefening of zet de opdracht aan.
- **Overdragen:** stukken die nog niet gekend zijn, schuiven automatisch mee naar de nieuwe week (sinds 2026-12-15 volgens hun status, §4.12; vroeger rood en oranje).
- **Dagscherm "Vandaag":** lijst van de onderdelen van vandaag met een knop om te starten. Per onderdeel staat al ingesteld welke lagen, welk tempo en welke zin gebruikt worden. Afvinken na het oefenen.
- Een gemiste dag: de resterende onderdelen worden over de overige dagen tot dinsdag herverdeeld, binnen het dagbudget. Past het niet, dan vervalt eerst de tweede oefenbeurt van een zin ("op tempo"); het scherm meldt hoeveel. Woensdag blijft de generale repetitie.
- **Gebouwd (2026-12-13):** vrijdag = lesintro (3 min) + ritme per stuk (ritmelaag, maat- en ritmetik); za–ma = per zin "noten en vingers" (namen en vingers aan, trompetklank, 60 %), moeilijkste zinnen eerst, en minstens een dag later "op tempo" (boek-track, 75 %, of het beste tempo tot nu toe); dinsdag = zinnen aan elkaar; woensdag = generale (100 %, track, niet herhalen). Een taak starten opent het stuk met de juiste zin, lagen en tempo, met een gele taakbalk ("✓ Taak klaar"). Testen op een andere datum: `?today=JJJJ-MM-DD` in de adresbalk.

### 4.10 Lesintroductie en woordenlijst (V1)
- Per les een introscherm met de **nieuwe noten** (notatie, do-re-mi-naam, vingerzetting, klankvoorbeeld) en **nieuwe begrippen** (bv. syncope, segno, D.S. al Coda, ritenuto) met de uitleg uit de lesbalk.
- Een **woordenlijst** met alle begrippen en noten tot en met de huidige les.
- Een **vingerzettingsoverzicht** met alle noten van deel 1.
- **Gebouwd (2026-12-13)** voor les 17 tot 20 (uit de foto's, `content/deel1/lessen.json`): tabblad "Les" met nieuwe noten (notenbalk, naam, vingerzetting, ▶ Beluister), begrippen, de stukken van de les, de woordenlijst en een vingerzettingsoverzicht (fa♯ tot do''', tik om te horen). De overige lessen volgen met de PDF.

### 4.11 Speciale oefentypes (V2)
- **Echo-oefening** (gebouwd 2026-12-15; sinds 2026-12-16 in de **stukkenlijst** van het oefenscherm en niet meer in het tabblad Les, en als taak in de weekplanner, op haar plaats in het boek: voor het eerste stuk van de les met een latere bladzijde of hoger tracknummer; gekozen vervangt ze de partituur; de bedieningsbalk blijft met afspelen, tempo (50 tot 120 %, zelfde toonhoogte) en herhalen, plus een schuifbalk om in de track te springen; de groepjes zijn er niet, want er is geen partituur): de track van het boek laat zelf ruimte om elk stukje na te spelen (de begeleiding loopt door), dus de app speelt de track gewoon af. Daarbij de **gebruikte tonen** uit het kader van het boek (tik = horen, met vingerzetting) en de twee **vragen uit het boek**, met controle: maatsoort 3/4 of 4/4, opmaat ja of nee. Gegevens in `lessen.json` (`echo: [{track, page, tones, time, pickup}]`). De antwoorden zijn afgeleid uit de opname (het aftellen en de akkoordwissels, getoetst aan zeven stukken met gekende maatsoort; voor track 89 klopt het met de potloodnotitie in het boek): track 86 = 3/4 met opmaat, 89 = 4/4 zonder, 93 = 3/4 met opmaat. **Uitgeschreven in noten** (2026-12-16, op vraag van David): de echo's van track 86, 89 en 93 zijn uit de opname gehaald (`type: echo`, met tijdskaart) en openen zoals een stuk, met de hele bedieningsbalk en alle groepjes (boek-track, tempo, zinnen, lagen, vingers, uitgeklapt). Bovenaan staan de tonen en de twee vragen; de noten, voortekening, maatsoort en tellen zijn **verborgen** tot je op "Toon de noten (oplossing)" tikt ("luister" en "jij" boven de notenbalk blijven zichtbaar, en de cursor loopt mee). Elke oproep is 2 maten, daarna 2 maten om na te spelen. De transcriptie is gemaakt met basic-pitch, toonhoogtevolging en een vergelijking met de tonen uit het kader, waarbij de begeleiding van de echomaat (zelfde begeleiding, zonder trompet) wordt afgetrokken, en getoetst met `trackcheck.py`; door David na te luisteren. Een echo-oefening zonder uitgeschreven noten valt terug op de track met de schuifbalk. **Track 83** (blz. 42) hoort bij de echo-oefening en niet bij *Hittegolf* (dat heeft in het boek geen track; rechtgezet 2026-12-29, 4/4 zonder opmaat).
- **Duet** (gebouwd 2026-12-16, groepje **Duet**, enkel bij een duet): beide stemmen op een akkolade, stem 1 boven zoals in het boek. **Ik speel stem 1 / stem 2**: de notenbalken blijven op hun plaats, de cursor, tellen, notennamen en vingerzettingen springen naar de balk van jouw stem (wens van David 2026-12-16). De app speelt de **andere stem** (ronder klinkende trompet, eigen volume, aan/uit); Trompet uitzetten = jouw stem zelf spelen. Teksten, dynamiek en sprongen staan één keer, bij de bovenste stem. In het `.hls`-bestand volgt de tweede stem na een regel `=== stem 2`, maat per maat; de structuur (herhalingen, volta's, sprongen) komt van stem 1. Uitgeklapt werkt ook bij een duet (sinds 2026-12-16): beide stemmen voluit. Omgezet: *Let's Go!* (les 19), *Swingmars* (les 20); *Op maat gemaakt* volgt met les 18.
- **Klapduet / ritme** (gebouwd 2026-12-16): als duet met `type: klapduet`, altijd in ritmenotatie (onderste stem met de stokken naar beneden), met de telling eronder (laag Tellen). Beide stemmen klinken als handgeklap (jouw stem helderder). **Meetikken**: tik je eigen stem mee (grote knop, ergens op de partituur of Enter); per noot groen = op tijd (binnen 0,09 s), oranje = te vroeg, blauw = te laat, en een telling met de gemiste noten; elke doorgang begint opnieuw. Omgezet: Klapduet blz. 49 (les 19); die van blz. 45 en 47 volgen met les 18.
- **"Zet zelf de komma's"** (gebouwd 2026-12-15, groepje **Opdracht**): de gebruiker tikt op een noot, de komma komt erna (nog eens tikken = weg); de eigen komma's blijven bewaard (gesynchroniseerd). **Vergelijk** toont groen = samen, oranje = enkel in het antwoord, grijs = enkel bij jou. Het antwoord: bij een stuk waar het boek zelf komma's drukt, de komma's van het boek (die zijn tijdens de opdracht verborgen); bij de stukken waar het boek het aan de speler laat (header `exercise: kommas`), het voorstel van de app: na een lange noot vlak voor elke zinsgrens (2 maten in 4/4, 4 in kortere maten), niet in een boog of overbinding, niet waar een rust al adem geeft. Getest tegen de komma's die het boek wel drukt: ongeveer de helft valt exact samen, de rest is smaak (dat zegt de app ook).
- **"Noem de notennamen"** (gebouwd 2026-12-15, groepje **Opdracht**): een noot licht op, de gebruiker kiest de do-re-mi-naam (de zeven namen plus de verhoogde en verlaagde die in het stuk voorkomen). Juist = groen en de toon klinkt; pas de tweede keer juist = oranje; twee keer fout = rood met de naam eronder. Tijdens de quiz geen notennamen, vingerzettingen of kleuren in de partituur. Volgorde zoals geschreven of door elkaar. Bij de stukken waar het boek het vraagt (header `exercise: notennamen`) staat "uit het boek" en heeft Opdracht een stip.
- **Klapoefening, Kleur de klap en Luisterquiz** (gebouwd 2026-12-17, wens van David): `type: klapoefening` = een ritme op één lijn zoals in het boek (de andere lijnen en de sleutel verborgen; de app luistert niet naar je klappen), `type: luisterquiz` = welk van de gedrukte stukjes speelt de track (geen cursor, die zou het antwoord verraden). Beide openen met **enkel de boek-track** aan (bij het volgende stuk komt de vorige keuze terug, tenzij je zelf iets koos). Noten met `!` in het `.hls`-bestand: met `exercise: oplossing` het antwoord uit het boek (blz. 53), getoond met de optie **Oplossing** in het groepje Opdracht (groen); zonder die opdracht zijn het dikke noten (Ritme-klapoefening: "de dikke noten luid"). `showtime: no` verbergt de maatsoort (Kleur de klap: de maat is net de vraag). Omgezet: Luisterquiz (track 6), Ritme-klapoefening (10, 11), Kleur de klap (15, 16). Bij Kleur de klap en de Luisterquiz speelt de track het stukje twee keer, met opnieuw aftellen; de tijdskaart volgt enkel de eerste keer.
- **Improvisatie:** het kader met bruikbare tonen wordt getoond met vingerzetting; de solo-maten spelen af met de track. Zelf een solo schrijven in die maten: §4.16.

### 4.12 Voortgang (V1)
- Per stuk en per zin: **rood / oranje / groen** (zelfbeoordeling na het oefenen), hoogst gehaalde tempo, aantal oefenbeurten, laatste oefendatum.
- **Gewijzigd (2026-12-15, keuze van David):** rood/oranje/groen vervangen door een **status per stuk**, zelf te zetten: nieuw, ontdekken (vooral ritme), aanleren (traag, 65 tot 85%), verfijnen (vol tempo; heette eerst "bijna klaar", hernoemd 2026-12-16), gekend. De app stelt na drie oefenbeurten een volgende status voor; David bevestigt met één tik. De stukkenlijst toont de status en filtert erop. **Weekplanner (2026-12-15):** de stukken van vorige week die nog niet gekend zijn, komen terug met een taak die bij hun status past: nieuw of ontdekken = het ritme, aanleren = traag (75%), verfijnen = op vol tempo. Een stuk dat ook deze week huiswerk is, krijgt geen aparte herhaling. Stukken die verder staan (verfijnen, gekend) krijgen hun zinnen later in de week.
- Een overzicht per les met de kleuren van alle stukken.
- Een eenvoudige oefenkalender (welke dagen geoefend, hoeveel minuten).

### 4.13 Synchronisatie tussen toestellen (V2, gebouwd 2026-12-15)
**Doel (David, 2026-12-15):** de app naadloos op meerdere toestellen gebruiken (tablet, laptop, telefoon). Wie een oefensessie op het ene toestel stopt, kan ze op het andere verderzetten met dezelfde instellingen, zinnen, markeringen, status en statistieken. De statistieken die al op de verschillende toestellen staan, gaan niet verloren.

**Wat wordt gesynchroniseerd (per account)**
| Gegeven | Sleutel | Samenvoegen |
|---|---|---|
| Instellingen: lagen, vingers, metronoom, volumes, bron (Boek-track/Trompet), aftellen (manueel), herhalen | `hls:settings` | nieuwste wint |
| Per stuk: eigen zinnen, gemarkeerde noten, status, laatst gebruikte speelsnelheid, laatst gekozen zin, beste tempo | `hls:<stuk>` | nieuwste wint; bij de eerste sync van een toestel worden zinnen en markeringen samengevoegd (unie), status en beste tempo het hoogste |
| Laatst geopende stuk (overnemen op een ander toestel) | `hls:last` | nieuwste wint |
| Weekplan (huiswerk, taken, afgevinkt) en eerdere weken | `hls:week`, `hls:weeks` | nieuwste wint; bij de eerste sync: het plan van de recentste les, afgevinkte taken samengevoegd |
| Statistieken: oefentijd, aantal keer geoefend, tempo van de laatste beurten | `hls:stats:<toestel>` | elk toestel schrijft enkel zijn eigen sleutel; de app telt alle toestellen op. Zo gaat er nooit iets verloren, ook niet als twee toestellen tegelijk offline oefenen. |

Niet gesynchroniseerd: het gekozen tabblad (per toestel), de toestel-id en de sync-boekhouding.

**Oefentijd per stuk**
- Telt vanaf het openen van een stuk in het tabblad Oefenen tot het sluiten (ander stuk, ander tabblad, app dicht).
- Elke handeling (tikken, toets, scrollen, instelling, play/stop) houdt de sessie open. Na **5 minuten zonder handeling** of wanneer het **scherm uitgaat** (app op de achtergrond) is het oefenen gedaan: de tijd na de laatste handeling telt niet mee. Afspelen zonder aanraken telt als oefenen zolang er binnen 5 minuten weer een handeling volgt.
- Getoond in de statistieken (status van het stuk): totale oefentijd van alle toestellen samen.

**Werking**
- **Offline-first:** alles blijft lokaal werken (`localStorage`); elke wijziging krijgt een tijdstempel. Bij verbinding stuurt het toestel zijn wijzigingen en haalt het die van de andere toestellen op.
- **Wanneer:** bij het starten van de app (kort wachten, dan verder zonder), 2 seconden na een wijziging, bij terugkeren naar de app, elke minuut zolang de app open is, en bij het wegzetten van de app.
- **Server:** `sync.php` op de eigen hosting (PHP 8.4, getest 2026-12-15: mag schrijven, ziet de login), achter dezelfde login. Eén bestand per account in `trompet/data/` (niet via het web leesbaar), met een dagelijkse reservekopie (14 dagen). Elke gebruiker heeft zijn eigen gegevens.
- **Bestaande gegevens:** bij de eerste start van de nieuwe versie verhuist elk toestel zijn eigen tellingen naar zijn eigen statistiekensleutel; bij de eerste sync worden de gegevens per stuk samengevoegd in plaats van overschreven.
- Wijzigingen van een ander toestel verschijnen meteen (niet tijdens het afspelen: dan na stop). Het stuk wisselt niet vanzelf; bij het starten opent de app wel het laatst geopende stuk, ook als dat op een ander toestel was.
- Tijdstempels komen van de klok van elk toestel (die staan normaal automatisch juist).

### 4.14 Later
- **Microfoonfeedback:** de app luistert mee en kleurt noten groen of rood op toonhoogte en timing; ingebouwde stemapparaat.
- **Volumemeter** voor dynamiek (gespeeld volume tegenover de gevraagde dynamiek).
- **Opnemen en terugluisteren**, eventueel naast de boek-track.
- Delen 2, 3 en Bonus.

### 4.16 Solo-editor: zelf noten schrijven (V2, gebouwd 2026-12-15)
Vraag van David (2026-12-15), uitgewerkt met hem. In *Power Zone* (les 20, track 97) staat een lege notenbalk om zelf een solo te improviseren. De editor werkt voor **elk stuk met maten om zelf in te vullen**: in de bron een `rest:N "solo"` (zie README, .hls-formaat).

- **Bewerkmodus:** de knop **Solo** (potlood) staat enkel bij stukken met solomaten. Buiten de bewerkmodus werkt de partituur zoals altijd (tikken kiest een zin). In de bewerkmodus krijgen de solomaten een lichtgele achtergrond; de noten van het boek blijven altijd ongewijzigd. **Klaar** sluit de modus.
- **Invoer door te tikken op de notenbalk:** de hoogte bepaalt de toon, de plaats in de maat het moment (op het raster van de laatst gebruikte duur). Inzoomen met knijpen maakt het preciezer. **Nog eens tikken op dezelfde noot** wisselt de duur: hele, halve, kwart, achtste, zestiende, en weer rond. Tikken op een noot op een andere hoogte verandert de toon.
- **Tonen** (keuze in de balk, de lijst staat erbij): **Boek** (het kader "je kunt deze tonen gebruiken", standaard als het stuk er een heeft), **Geleerd** (alle tonen uit de stukken en lessen tot en met deze les), **Toonladder** (de tonen van de toonsoort van het stuk, binnen het geleerde bereik). Tik je een toon die niet in de keuze zit, dan neemt de app de dichtstbijzijnde toon die er wel in zit; op een lijn of tussenruimte met een toon uit de keuze geldt de voortekening van het stuk.
- **Ritme klopt altijd:** wat niet gevuld is, is rust. Een noot die niet past, wordt korter tot ze wel past (ze loopt nooit over de volgende noot of de maatstreep). De balk toont hoeveel tellen er in de maat nog vrij zijn.
- **Op de gekozen noot** (blauw): ▲ ▼ (een toon hoger of lager in de keuze), **Punt**, **Binden** (overbinding met de volgende noot van dezelfde toon, ook over de maatstreep), **Wis**, **Wis maat** (alle noten van de maat van de gekozen noot). Verder **↶ ↷** (ongedaan maken, opnieuw), **Kopieer maat** (daarna tikken op de doelmaat), **Alles wissen**.
- **Voorbeeld:** de app stelt een solo voor als vertrekpunt die **voortbouwt op de melodie van het stuk** (wens van David, 2026-12-15). De solomaten worden zinnen van vier maten; elke zin neemt vier maten van de eigen melodie en varieert ze: de eerste zin citeert het thema met een paar versieringen, de middelste zinnen herhalen het een toon hoger of lager (sequens) of werken het uit (melodie omgekeerd, ritme van een andere maat, doorgangsnoten, samengevoegde noten), de laatste zin keert terug naar het einde van het thema. Elke zin eindigt op een lange noot: halverwege op de kwint van de slottoon, op het einde op de toon waarmee het stuk eindigt. Alle tonen komen uit de keuze; waar de melodie erbuiten gaat, schuift de zin op zodat de vorm blijft. Elke keer een ander voorbeeld. Een solo begint altijd leeg; het voorbeeld komt er enkel op vraag.
- **Afspelen:** de solo speelt met de trompetklank, bovenop de boek-track als je beide kiest; alle lagen (notennamen, tellen, vingers, cursor, meescrollen) werken ook op de eigen noten. Een zin over de solomaten oefen je in een lus zoals elke zin.
- **Bewaren:** één solo per stuk (geen versies), gesynchroniseerd tussen de toestellen (sleutel `hls:solo:<stuk>`, de nieuwste wint).
- Niet gevraagd: meerdere versies van een solo, inspelen met de microfoon.

### 4.17 Help, naamsvermelding en licentie (gebouwd 2026-12-16)
Een Help-knop helemaal rechtsboven opent een venster met gestructureerde uitleg over de werking en de functies van de app (tabbladen, weekplanner, oefenen, zinnen en verloop, groepjes, status en oefentijd, les en echo, solo/duet/opdrachten, offline en sync), en onderaan de naamsvermelding (David Steeman, met Claude (Opus 5.5) en Qwen3.8) en de licentie (code MIT; het lesmateriaal uit het boek niet, enkel voor wie het boek aangekocht heeft). Naamsvermelding en licentie staan ook onderaan de welkomstpagina (inlogscherm).

### 4.18 Feedback op het lesmateriaal (gebouwd 2026-12-18)
- Opdracht van David: bij elke les een plaats om fouten in het omgezette lesmateriaal te melden, met voorgekauwde opmerkingen (uit wat bij het omzetten opviel) en vrije tekst, centraal bewaard op de server, om later door een LLM te laten verwerken.
- **Waar:** knop **Feedback** naast de lestitel in het tabblad Les (hele les of een stuk kiezen), een knopje **!** naast elk stuk van de les, en **Fout in dit stuk melden** in het statusvenster van het oefenscherm. Niet in de demo.
- **Venster:** over (hele les of een stuk), aankruisvakjes met opmerkingen (track en trompet niet gelijk, aftellen, noten, ritme, voortekens/toonsoort, maatsoort, herhalingen/sprongen, dynamiek/articulatie/bogen, tempo, titel/track/bladzijde, stuk ontbreekt, solo, echo, duet, lesgegevens, partituurweergave), maat of maten, toelichting. Onderaan wat dit account eerder over de les meldde, met status (open / verwerkt).
- **Opslag:** `feedback.php` (achter dezelfde login) voegt per melding één JSON-regel toe aan `data/feedback.jsonl` (niet via het web leesbaar), met id, tijd, account, deel, les, stuk, opmerkingen, maten, tekst, appversie en status `open`. Zonder verbinding wacht de melding op het toestel (`hlsq:feedback`) en gaat ze bij de volgende start of melding mee.
- **Verwerken:** `tools/feedback.py pull` haalt het bestand via FTP naar `content/work/feedback.jsonl` (private repo) en toont de open meldingen; na het verbeteren zet `tools/feedback.py done ID ...` ze op `fixed` (samengevoegd met de serverversie en teruggezet).

### 4.15 Demo-modus (gebouwd 2026-12-15)
Vraag van David (2026-12-14); beslissing van David (2026-12-15): **een zelf gegenereerd voorbeeldstuk**, niets uit het boek (§9 vraag 6).

Wie de app voor het eerst opent, moet inloggen. Zonder account kan je dus niet tonen hoe de app werkt.

- **Waar:** https://www.steeman.be/trompet/demo/, zonder login. De rest van `/trompet/` blijft achter de login (basic auth); de map `demo/` heeft een eigen `.htaccess` (`Require all granted`) en bevat enkel de app en het voorbeeldstuk.
- **Login met knop Demo:** het inlogvenster van basic auth kan geen knop krijgen. Wie het inloggen annuleert of een fout wachtwoord geeft, krijgt een welkomstpagina (`ErrorDocument 401`) met **Inloggen** en **Demo bekijken**. In de demo zelf staat bovenaan "Demo · inloggen".
- **Inhoud:** één stuk, *Zonnige wandeling* (zelf gecomponeerd, `demo/src/` in de publieke repo), complex genoeg om alles te tonen: opmaat, legatobogen, overbinding (ook over de maatstreep), staccato, accenten, ademkomma, dynamiek (mf, f, mp, p), herhaling met 1ste en 2de volta, segno, D.S. al Coda, Coda, rit., fermate, solomaten met een kader met tonen (solo-editor), een nieuwe toon (si♭). Een demo-les met woordenlijst (tab Les) en de weekplanner (tab Vandaag) werken mee.
- **Geen boek-track** (de opname is van het boek): afspelen met de trompetklank. **Geen sync** (geen account) en geen offline-modus (geen service worker).
- **Gescheiden van de echte app:** de demo staat op hetzelfde domein; al zijn opslag krijgt een eigen voorvoegsel (`hlsdemo|`), zodat hij nooit instellingen, statistieken of plannen van de echte app leest of verandert.
- **Controle bij elke build** (`tools/build_demo.sh`): de demo bevat enkel de app, de iconen, de welkomstpagina en de bestanden van `demo/`; anders stopt de build en de deploy.

## 5. Niet-functionele eisen
- **Offline:** na een eerste bezoek blijven alle stukken, tracks (deel 1: ca. 100 tot 150 MB) en functies werken zonder internet, via de cache van een service worker (PWA).
- **Toestellen:** browser (Chrome) op de Android-tablet (liggend, hoofdtoestel) en telefoons (staand en liggend); ook op de pc.
- **Toegang:** de inhoud (boek en audio) is auteursrechtelijk beschermd en enkel voor persoonlijk gebruik. De app is dus nooit open op internet bereikbaar, maar enkel via een privé-verbinding of met een login.
- **Latentie:** metronoom en ritmetik moeten strak lopen (audio-gestuurde timing, geen UI-timers). De cursor loopt synchroon met de audio (afwijking minder dan 50 ms).
- **Bediening tijdens het spelen:** grote knoppen, starten en stoppen met één tik, het scherm blijft aan tijdens het oefenen.
- **Geen bluetooth-pedaal.**
- **Persoonlijk gebruik:** de app wordt niet verspreid; de inhoud van het boek zit enkel in de eigen build.

## 6. Technische richting (bevestigd in fase 0, behalve verpakking)
- **App:** **web-app in de browser** (TypeScript, Vite), géén Android-app (beslissing 2026-12-13). Te openen op tablet, telefoon en pc. Wordt een installeerbare PWA (startscherm, schermvullend, offline cache). Daarvoor is **HTTPS** nodig, en dat ook voor scherm-aan (wake lock) en later de microfoon.
- **Notatie:** **Verovio** (gekozen in fase 0). Het zet MusicXML om naar SVG en behoudt de noot-id's, zodat noten afzonderlijk in te kleuren zijn. De lagen worden gemaakt door de MusicXML te bewerken vóór het tekenen: vingerzetting als *fingering*, notennamen en telling als *lyric*, en voor de ritmelaag een notenbalk van 1 lijn met slagwerksleutel.
- **Audio:** Web Audio API voor de gegenereerde trompetklank (sample-based) en voor sample-nauwkeurige metronomen. Tracks vertraagd met behoud van toonhoogte (time-stretching).
- **Herhalingen en sprongen:** de speelvolgorde wordt één keer berekend in de contentpipeline (Python) en meegeleverd in de JSON. De app gebruikt die lijst voor de cursor, de zinnen, de speelvolgorde-balk en de audiotijdskaart.
- **Hosting:** https://www.steeman.be/trompet/ op de LWS-hosting (Apache, FTP-deploy), afgeschermd met persoonlijke logins (basic auth; David, zijn lerares en enkele andere leerlingen met het boek). Eventuele andere leerlingen met een eigen boek krijgen een eigen account.
- **Sync (V2):** `sync.php` op de bestaande LWS-hosting, achter dezelfde login, met de gegevens in een bestand per account (beslissing 2026-12-13, gebouwd 2026-12-15, §4.13).
- **Contentpipeline:** scripts in de repo (PDF naar afbeeldingen, Audiveris, validatie van MusicXML, generator voor de tijdskaarten), met de resultaten als versiebeheerde contentbestanden.

## 7. Fasering
| Fase | Inhoud |
|---|---|
| **0. Proef** ✅ | Les 19, tracks 94 en 95 omgezet en gesynchroniseerd. Werkend prototype met partituur, lagen, metronomen, boek-track, zinnen en tempotrainer (zie README, "Fase 0"). Nog open: notenherkenning op de PDF testen. |
| **1. Content deel 1** | PDF van deel 1 volledig omzetten, metadata, tijdskaarten, controle |
| **2. V1-app** (grotendeels ✅, wacht op content) | bibliotheek, partituur, lagen (ritme/toonhoogte/vingers), metronomen, boek-audio, zinnen, tempotrainer, weekplanner, lesintro, voortgang |
| **3. V2** | articulatie- en dynamieklaag ✅ (2026-12-13, zie §4.3), sync tussen toestellen ✅ (2026-12-15, via de eigen site, §4.13), verloopvisualisatie (pijlen, uitgerold, schema; volgend), speciale oefentypes |
| **4. Later** | microfoon, opnemen, delen 2, 3 en Bonus, demo-modus (§4.15) |

## 8. Referentievoorbeeld: *Melodie van de taiga* (deel 1, les 19, track 95, p. 48)
Gebruikt als acceptatietest voor V1:
- 3/4, 3 mollen (sib, mib, lab), intro van 4 maten rust, segno, 1e/2e volta, D.S. al Coda, Coda met rit. en fermate, dynamiek p, f en mf, legato's, gepunteerde kwartnoten, fa♯ (voorteken in de maat).
- **Ritmelaag:** gepunteerde kwart + achtste en de legato-achtsten duidelijk zichtbaar, met telling.
- **Vingerlaag:** mib, lab, sib en fa♯ gemarkeerd met cijfers.
- **Verloop:** cursor volgt intro → segno → volta 1 → herhaling → volta 2 → … → D.S. → Coda.
- **Zin:** een zin uit maat 7 tot 8 kan in een lus geoefend worden met de boek-track op 60%, en de tempotrainer brengt die naar 100%.

## 9. Open vragen
1. Hoeveel lessen telt deel 1, en waar eindigt deel 1 in de PDF? (Volgt uit de scan.)
2. Bevat de Complete uitgave aparte pagina's met extra ritme-oefeningen (bv. "zie bladzijde 55") die als eigen oefeningen in de app moeten?
3. Welke vingerzettingsvarianten gebruikt de leraar (bv. alternatieve grepen voor hoge noten)?
4. Welke server wordt gebruikt voor de sync (V2), en onder welke domeinnaam? **Beantwoord 2026-12-13:** de eigen site (script op de LWS-hosting, achter de bestaande login), zie §4.13. Getest 2026-12-15: het script mag schrijven en ziet de login.
5. Moet de gegenereerde trompetklank realistisch zijn (samples), of volstaat een eenvoudige klank? **Beantwoord 2026-12-16:** David vindt de gegenereerde klank (A) het best, Musyng Kite (C) ook goed; alle vier zijn kiesbaar (groepje Metronoom, Trompetklank). Een set opnames wordt pas geladen als ze gekozen is (ongeveer 0,9 MB, ook offline); de andere stem van een duet blijft gegenereerd.
6. Demo-modus (§4.15): hoe mag het stuk uit het boek zonder login getoond worden (toestemming, demo-code of een eigen voorbeeldstuk)? **Beantwoord 2026-12-15:** een eigen voorbeeldstuk, niets uit het boek.
