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
- Tests (Playwright, chromium-headless-shell): `app/.tests/week.mjs`, `phone.mjs` en `beats.mjs` tegen de dev-server, `offline.mjs` tegen `npm run preview` (4173), `online.mjs` tegen de live site. Start `vite preview` zelf en stop alleen dat proces: kijk eerst of er al iets op 4173 draait. `?today=JJJJ-MM-DD` simuleert een datum, `?view=today|practice|lesson` kiest het tabblad.
- Deploy: `tools/deploy.sh` (bouwt en uploadt via FTP; `--no-audio` om mp3's over te slaan).
- Twee git-repos: commit app-wijzigingen hier, contentwijzigingen in `content/` (eigen repo).

## Stand (2026-12-13) en volgende stappen
- Gebouwd: oefenscherm (lagen, metronomen, boek-track met tijdskaart, zinnen, tempotrainer, voortgang, zichtbare tellen op de notenbalk), weekplanner (tab Vandaag), lesintro/woordenlijst/vingerzettingen (tab Les), offline/PWA. Inhoud: enkel les 19 (Carmen, track 94; Taiga, track 95), lesgegevens les 17-20.
- Zichtbare tellen (2026-12-13, `app/src/beats.ts`, SPEC §4.4): laag "Tellen" (+ "met &") in de rij Lagen. Op David zijn verzoek toegevoegd: rusten lichten op zoals noten, en een opmaat aan het begin van een stuk wordt als volle maat geteld (1 en 2 stil, 3 en 4 op de opmaatnoten; de track begint pas bij de opmaat). Die twee laatste zijn nog niet door David nagekeken. Gecommit en gedeployd op 2026-12-13 (controle op de tablet volgt).
- Na Davids kijk op de tablet (2026-12-13, gecommit en gedeployd): de notenbalk verspringt niet meer bij aan/uit van een laag, geen dubbele telling in de ritmelaag, maatnummers boven elke maat in de partituur (`drawNumbers` in `beats.ts`; de balk met de speelvolgorde blijft omdat die herhalingen en sprongen toont), schakelaar "Vingers: uit" als laag. Maatnummers en vingerzetting-laag zijn nog niet door David nagekeken.
- Rusten staan niet in de content-JSON: `readRests` in `beats.ts` leest ze uit de MusicXML (met id `r<maat>n<index>`), zodat de cursor ze kan laten oplichten.
- Wacht op: PDF-scan van deel 1 (komt op de fileshare `/storage/fileshare/`). Dan: Audiveris testen, heel deel 1 omzetten naar `.hls` + `lessen.json`, tijdskaarten, controle.
- Open vraag aan David: kloppen Carmen en Taiga noot voor noot met het boek?
- Backlog: V2-functies (articulatie/dynamiek, verloopvisualisatie, speciale oefentypes, sync-server: weekplan en voortgang zitten nu per toestel in localStorage), aftellen van 1 of 2 maten instelbaar (SPEC §4.4), export/import van voortgang als tussenoplossing vóór de sync-server (SPEC §4.13), betere trompetklank.
