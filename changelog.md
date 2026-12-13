# Changelog: HorenLezenSpelen-app

## 2026-12-13: Spec, prototype les 19, online achter login, weekplanner, lesintro, offline, git

### Doel
Oefen-webapp voor trompet bij *Horen, lezen & spelen, Complete uitgave trompet* (De Haske), voor David en zijn lerares, op Pixel 6, Pixel 7 Pro en Galaxy-tablet (liggend). Instructies stonden onderaan `/storage/fileshare/transfer.txt`.

### Wat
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
5. **Online:** https://www.steeman.be/trompet/ via `tools/deploy.sh` (FTP met `~/.netrc`), basic auth (`deploy/htaccess`, accounts david en eline; wachtwoorden in `deploy/accounts.txt`, lokaal). Skill `deploy-website` aangepast om `trompet/` en de root-`.htaccess` uit te sluiten.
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

Geverifieerd: typecheck OK; weeksimulatie (gemiste weekend-dagen: ma 18 min, di 17 min, 9 herhalingen geschrapt); offline herladen en boek-track afspelen werkt lokaal en live; login 401 zonder/met fout wachtwoord, 200 voor david en eline.

### Notes / follow-ups
- Weekplan, voortgang en eigen zinnen staan in `localStorage` per toestel; synchronisatie is V2.
- De foto's staan ook nog in de lokale map `foto's boek/` (genegeerd door git); een kopie zit in de private repo onder `bron/fotos/`.
- Wacht op de PDF-scan van deel 1: dan Audiveris testen en heel deel 1 omzetten.
- Open vraag: kloppen Carmen en Taiga noot voor noot met het boek?
- `transfer.txt` op de fileshare bevat onverwante wachtwoorden in platte tekst; David is aangeraden ze te verwijderen.
- Backlog: zichtbare metronoomtikken op de notenbalk (SPEC §4.4), V2-functies, betere trompetklank.
