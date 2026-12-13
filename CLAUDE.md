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
- Gebouwd: oefenscherm (lagen, metronomen, boek-track met tijdskaart, zinnen, tempotrainer, voortgang, zichtbare tellen op de notenbalk), weekplanner (tab Vandaag), lesintro/woordenlijst/vingerzettingen (tab Les), offline/PWA. Inhoud: enkel les 19 (Carmen, track 94; Taiga, track 95), lesgegevens les 17-20.
- Lagen in de rij Lagen (2026-12-13, `app/src/beats.ts`, SPEC §4.3 en §4.4): Ritme, Notennamen, Tellen (+ "met &", halve tellen als "&"), Maatnummers (boven elke maat in de partituur, "0" = opmaat, "i" = intro-maat), Vingers: uit / Moeilijke / Alle. De tellen en de noten/rusten lichten op tijdens het afspelen. Aan of uit van een laag mag de notenbalk niet laten verspringen. De balk met de speelvolgorde onder "Hoe ging het?" is op verzoek van David weg (dubbel met de maatnummers); een eigen zin maak je door twee keer op een maat in de partituur te tikken (de beginmaat krijgt een kader).
- Lagen Articulatie en Dynamiek (2026-12-13, SPEC §4.3): de kleuren komen van css-klassen `artic` en `dynam` op `#score`; de band achter de noten, de grote dynamiektekens, de ringen om verlengpunten en de legenda tekent `beats.ts` als svg-lagen (`drawDynamics`, `drawDotRings`, `drawLegend`). Volgende V2-onderdeel: verloopvisualisatie (SPEC §4.6). Nog niet door David nagekeken.
- **Aftellen volgt het boek** (regel van David, 2026-12-13): bij de boek-track is het aftellen dat van de opname (Carmen: "half half kwart kwart" = 6 tikken vóór si, sib; taiga: 2 maten), zonder track dezelfde lengte uit de tijdskaart, en altijd hoorbaar ook met de maattik uit. Niet zelf een andere telwijze verzinnen: een eerdere poging ("opmaat als volle maat", tellen 1 en 2 stil) was fout en is teruggedraaid.
- De laatste ronde (grotere cijfers, laag Maatnummers, "&" in plaats van streepjes, aftellen uit het boek) is nog niet door David nagekeken.
- Rusten staan niet in de content-JSON: `readRests` in `beats.ts` leest ze uit de MusicXML (met id `r<maat>n<index>`), zodat de cursor ze kan laten oplichten.
- **Omzetten vanaf foto's (2026-12-13):** David zette foto's van bladzijde 42 tot 47, 50 en 51 in `foto's boek/` (les 16, 17, 18, 20). Werkwijze staat in README ("Omzetten vanaf foto's"): `notescan.py` per notenbalkregel, ritme zelf lezen van een vergroting, `.hls` schrijven, met track `trackcheck.py --write`. Gereed: les 17 (3 stukken, zie changelog). Nog: les 16, 18 en 20 (14 stukken met één stem). David controleert op de tablet.
- Wacht op: PDF-scan van deel 1 (komt op de fileshare `/storage/fileshare/`). Dan: Audiveris testen, heel deel 1 omzetten naar `.hls` + `lessen.json`, tijdskaarten, controle.
- Open vraag aan David: kloppen Carmen en Taiga noot voor noot met het boek?
- Backlog: V2-functies (articulatie/dynamiek, verloopvisualisatie, speciale oefentypes), aftellen van 1 of 2 maten instelbaar (SPEC §4.4), betere trompetklank.
- **Sync tussen toestellen (V2, SPEC §4.13):** David koos op 2026-12-13 voor sync via de eigen site (PHP-script op de LWS-hosting, achter dezelfde login, gegevens per account), met de opdracht "als dat pas in een latere fase is gepland, wacht daar dan op". Dus niet uit eigen beweging bouwen: het staat in fase 3. Tot dan staan weekplan, voortgang en eigen zinnen per toestel in `localStorage` en telt elk toestel apart.
