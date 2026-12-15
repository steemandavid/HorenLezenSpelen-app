# Vormgeving: werkplan (2026-12-15)

Akkoord van David (2026-12-15) op de feedback, punten 2 tot 7:
- Aftellen en Herhalen als kleine icoonschakelaars in de afspeelbalk.
- Uitklappen als zwevend paneel (duwt de partituur niet weg), één tegelijk open.
- Ingeklapte groep toont wat aan staat ("Lagen: Ritme · Tellen").
- "Noten markeren" bij de zinselectie, niet bij Weergave.
- Partituur past in het scherm; lange stukken scrollen **predictief** mee
  (volgende notenbalk al zichtbaar vóór het einde van de huidige).
- Lesselector en zoekveld samen in één veld ("Kies of zoek een stuk…").
- Geen voorgeselecteerde zinnen meer: enkel "Hele stuk" en een eigen selectie.
- Aftelbolletjes vóór de maatnummering, op dezelfde rij, vlak boven de partituur.
- Favicon/icoon: gouden trompet op lichte achtergrond, ook linksboven in de app.
- Punt 1 (Gelukt/Nog niet en Rood/Oranje/Groen altijd zichtbaar): ik gebruik deze niet, ik stel het tempo liever manueel in. Vervang dit door een andere statusaanduiding; nieuw, ontdekken, aanleren, bijna klaar, gekend. Ik wil deze aanduiding graag zelf kunnen zetten per stuk. Zo kan ik aangeven waar ik sta in het leren van het stuk, en kunnen we er later op filteren (bvb alle stukken die gekend zijn, of alle nieuwe stukken waaraan ik nog niet ben begonnen). Je zou eventueel automatisch deze status kunnen aanpassen: ontdekken is vooral op ritme oefenen, aanleren is op laag tempo (tussen 65 en 85%), bijna klaar is op vol tempo spelen.

Toestellen: vooral tablet (liggend en staand), soms laptop, telefoon af en toe (vooral luisteren).

## Stappen
1. [x] Icoon (a gekozen, 2026-12-15): David zette drie trompetten in `favicons/` (kopieën als `app/public/voorstellen/trompet-a/b/c.png`). Na zijn keuze: op een lichte achtergrond als png 192/512 met **nieuwe namen** (de service worker cachet iconen cache-first), in `index.html`, manifest en linksboven in de app.
2. [x] 10 klikbare mockups in `app/public/voorstellen/index.html` (zelfverzonnen melodie, geen
   boekmateriaal), weergave tablet liggend/staand, laptop, telefoon. Live op https://www.steeman.be/trompet/voorstellen/ (achter de login). Test: `app/.tests/voorstellen.mjs <nrs> <land|port|phone|laptop> <lang 0|1> [ms spelen]` tegen de dev-server.
3. [ ] Testen (Playwright-screenshots), changelog, commit, push, deploy, live controleren met curl.
4. [x] Gebouwd in de app (2026-12-15), icoon a. David koos voorstel 2 met aanpassingen (2026-12-15): uitgewerkt als **voorstel 11** (stijl Donker podium met donkerblauwe bovenbalk, keuzelijst zonder toetsenbord + vergrootglas voor zoeken, Noten markeren bij Vingers). Wacht op zijn akkoord op voorstel 11 en de keuze van het icoon; daarna dat ontwerp echt in de app bouwen, inclusief de status per stuk (nieuw, ontdekken, aanleren, bijna klaar, gekend: zelf te zetten, de app stelt een volgende status voor, filter in de stukkenkiezer) in plaats van Gelukt/Nog niet en Rood/Oranje/Groen.
