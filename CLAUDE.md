# CLAUDE.md: Horen, Lezen & Spelen (trompet-oefenapp)

Lees eerst `README.md` (structuur, werken, .hls-formaat, deploy) en `SPEC.md` (functionele spec v0.2, V1/V2/Later). De gebruiker (David) spreekt Nederlands; antwoord in het Nederlands.

## Harde regels
- **Auteursrecht:** het lesmateriaal (omgezette stukken `.hls`, `lessen.json`, sync, bronfoto's, mp3's) staat ENKEL in de private repo `steemandavid/HorenLezenSpelen-content`, gekloond als `content/` (in `.gitignore`). Zet nooit materiaal uit het boek (noten, teksten uit de lesbalken, foto's, audio) in deze publieke repo, ook niet als voorbeeld in documentatie of tests.
- **Online versie** https://www.steeman.be/trompet/ staat achter basic auth (accounts david, eline; wachtwoorden in `deploy/accounts.txt`, lokaal, chmod 600, nooit committen of tonen). Nooit de login weghalen of de app publiek maken. Nieuwe accounts enkel voor mensen die het boek hebben.
- `AuthUserFile` moet het echte serverpad zijn: `/var/www/steeman.be/htdocs/trompet/.htpasswd`.
- De website-deploy (skill deploy-website) sluit `trompet/` en de root-`.htaccess` uit; laat dat zo.
- FTP-gegevens komen uit `~/.netrc`; nooit tonen.

## Werkwijze
- Content bouwen: `tools/.venv/bin/python tools/build_content.py deel1` (met tijdskaarten; `--no-sync` laat de track weg: nooit zo deployen).
- Dev: `cd app && npm run dev` (poort 5180). Typecheck: `npx tsc --noEmit`.
- Tests (Playwright, chromium-headless-shell): `app/.tests/week.mjs`, `phone.mjs`, `beats.mjs` en `layers.mjs` tegen de dev-server, `offline.mjs` tegen `npm run preview` (4173), `online.mjs` tegen de live site. Start `vite preview` zelf en stop alleen dat proces: kijk eerst of er al iets op 4173 draait. `?today=JJJJ-MM-DD` simuleert een datum, `?view=today|practice|lesson` kiest het tabblad.
- Deploy: `tools/deploy.sh` (bouwt en uploadt via FTP; `--no-audio` om mp3's over te slaan).
- **Na elke wijziging direct committen (op `main`), pushen en deployen, zonder het te vragen** (opdracht van David, 2026-12-13). Eerst testen en `changelog.md` bijwerken. David kijkt elke wijziging na op de live site.
- Live controleren gaat met curl (401 zonder login, 200 met; het script in de live `index.html` is dat uit `app/dist/assets/`). Een headless browser krijgt soms 403 van de DDoS-bescherming van de hoster (LWS/Anubis); dat ligt niet aan de app.
- Twee git-repos: commit app-wijzigingen hier, contentwijzigingen in `content/` (eigen repo).

## Stand (2026-12-13) en volgende stappen
- Gebouwd: oefenscherm (lagen, metronomen, boek-track met tijdskaart, zinnen, tempotrainer, voortgang, zichtbare tellen op de notenbalk), weekplanner (tab Vandaag), lesintro/woordenlijst/vingerzettingen (tab Les), offline/PWA. Inhoud: les 16, 17, 19 en 20 (les 18 nog niet), lesgegevens les 16-20.
- Lagen in de rij Lagen (2026-12-13, `app/src/beats.ts`, SPEC §4.3 en §4.4): Ritme, Notennamen, Tellen (+ "met &", halve tellen als "&"), Maatnummers (boven elke maat in de partituur, "0" = opmaat, "i" = intro-maat), Vingers: uit / Moeilijke / Alle. De tellen en de noten/rusten lichten op tijdens het afspelen. Aan of uit van een laag mag de notenbalk niet laten verspringen. De balk met de speelvolgorde onder "Hoe ging het?" is op verzoek van David weg (dubbel met de maatnummers); een eigen zin maak je door twee keer op een maat in de partituur te tikken (de beginmaat krijgt een kader).
- Lagen Articulatie en Dynamiek (2026-12-13, SPEC §4.3): de kleuren komen van css-klassen `artic` en `dynam` op `#score`; de band achter de noten, de grote dynamiektekens, de ringen om verlengpunten en de legenda tekent `beats.ts` als svg-lagen (`drawDynamics`, `drawDotRings`, `drawLegend`). Volgende V2-onderdeel: verloopvisualisatie (SPEC §4.6). Nog niet door David nagekeken.
- **Aftellen volgt het boek** (regel van David, 2026-12-13): bij de boek-track is het aftellen dat van de opname (Carmen: "half half kwart kwart" = 6 tikken vóór si, sib; taiga: 2 maten), zonder track dezelfde lengte uit de tijdskaart, en altijd hoorbaar ook met de maattik uit. Niet zelf een andere telwijze verzinnen: een eerdere poging ("opmaat als volle maat", tellen 1 en 2 stil) was fout en is teruggedraaid.
- De laatste ronde (grotere cijfers, laag Maatnummers, "&" in plaats van streepjes, aftellen uit het boek) is nog niet door David nagekeken.
- Rusten staan niet in de content-JSON: `readRests` in `beats.ts` leest ze uit de MusicXML (met id `r<maat>n<index>`), zodat de cursor ze kan laten oplichten.
- **Omzetten vanaf foto's (2026-12-13/14):** foto's van bladzijde 42 tot 47, 50 en 51 in `foto's boek/`. Werkwijze in README. Gereed en live: les 17 (3 stukken) en les 16 (5 stukken, nagekeken tegen de foto's). Renderen voor controle: `node /tmp/claude-1000/render.mjs OUT map/*.hls` (maakt png's van de .hls).
- **Te doen, in deze volgorde (opdrachten van David, 2026-12-14):**
  1. Les 20 is klaar en live (2026-12-14, 4 stukken met tijdskaarten); door David nog na te kijken.
  2. Les 18 afmaken: `088-michael-row-the-boat.hls` (+ sync), `p46-1-vliegeren.hls`, `p46-2`, `p46-3` staan er; nog te doen: Capriccio italien, Mars van de dronken draak, Tel en bel (+ syncs). Let op: een nieuwe notenbalk is `| // ...` (een regel die met `//` begint valt weg). Niet omzetten: klapduetten, duetten, echo-oefeningen, Mijn eigen stuk.
  3. Vormgeving: **gebouwd en live (2026-12-15)**, voorstel 11 uit `/trompet/voorstellen/` (README "Vormgeving van het oefenscherm", `docs/vormgeving-plan.md`). Door David na te kijken. Regels van David: stukkenlijst zonder toetsenbord (zoeken apart via vergrootglas); eigen zin = aftellen uit, Hele stuk = terug naar de laatste manuele instelling; geen voorgestelde zinnen en geen Gelukt/Nog niet of Rood/Oranje/Groen in het oefenscherm, wel een status per stuk; partituur past op het scherm, anders voorspellend scrollen; naamsvermelding van het Flaticon-icoon enkel in broncode en documentatie, niet zichtbaar in de app. Nog te doen: weekplanner laten overdragen op status in plaats van rood/oranje.
  4. Optie "partituur uitgeklapt": herhalingen, volta's en D.S. al Coda voluit uitschrijven (SPEC §4.6, uitgerolde versie).
- Wacht op: PDF-scan van deel 1 (komt op de fileshare `/storage/fileshare/`). Dan: Audiveris testen, heel deel 1 omzetten naar `.hls` + `lessen.json`, tijdskaarten, controle.
- Open vraag aan David: kloppen Carmen en Taiga noot voor noot met het boek?
- Backlog: V2-functies (articulatie/dynamiek, verloopvisualisatie, speciale oefentypes), aftellen van 1 of 2 maten instelbaar (SPEC §4.4), betere trompetklank, demo-modus zonder login (SPEC §4.15, fase 4: enkel vastgelegd, niet bouwen; botst met de harde auteursrechtregel tot David dat beslist, SPEC §9 vraag 6).
- **Sync tussen toestellen (SPEC §4.13): gebouwd en live (2026-12-15)** op uitdrukkelijke vraag van David (de eerdere "wacht op fase 3" is daarmee vervangen): `store.ts`, `sync.ts`, `public/sync.php`, gegevens per account in `trompet/data/` op de server (niet via het web leesbaar; nooit wissen of overschrijven bij een deploy). Statistieken per toestel in `hls:stats:<toestel>`, opgeteld. Oefentijd per stuk: `practice.ts` (5 minuten niets doen of scherm uit = gedaan). Lokaal testen met `php -S` (README). Nooit testen tegen de live gegevens van david of eline.
