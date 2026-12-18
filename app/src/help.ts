// Help: uitleg over de werking van de app, met naamsvermelding en licentie (knop rechtsboven).

export const CREDITS_HTML = `Gemaakt door <b>David Steeman</b>, met <b>Claude</b> (Opus 5.5, Anthropic) en <b>Qwen3.8</b>.`
export const LICENSE_HTML = `De code van de app valt onder de <a href="https://github.com/steemandavid/HorenLezenSpelen-app/blob/main/LICENSE" target="_blank" rel="noopener">MIT-licentie</a>.
Het lesmateriaal uit <i>Horen, lezen &amp; spelen</i> (De Haske) valt daar niet onder: het is auteursrechtelijk beschermd en enkel beschikbaar voor wie het boek aangekocht heeft.`

interface Section { id: string; title: string; body: string }

const ico = {
  play: '<span class="hk play-k" aria-hidden="true">▶</span>',
}

const SECTIONS: Section[] = [
  {
    id: 'kort', title: 'In het kort',
    body: `<p>Deze app helpt je de stukken uit het methodeboek <i>Horen, lezen &amp; spelen</i> te oefenen: de partituur, de opname uit het boek en een metronoom in één scherm, zodat je niets hoeft te starten of te pauzeren terwijl je je trompet vasthoudt.</p>
<p>Bovenaan kies je tussen drie tabbladen:</p>
<dl>
<dt>Vandaag</dt><dd>Wat je vandaag oefent: het huiswerk van de les, verdeeld over de week.</dd>
<dt>Oefenen</dt><dd>Een stuk oefenen met de partituur, de boek-track, lagen en metronoom.</dd>
<dt>Les</dt><dd>De nieuwe noten, begrippen en vingerzettingen van een les, en de echo-oefeningen. Met <b>Feedback</b> (of <b>!</b> naast een stuk) meld je een fout in het lesmateriaal: kies wat niet klopt, vul de maten en een toelichting in, en verstuur.</dd>
</dl>`,
  },
  {
    id: 'vandaag', title: 'Vandaag: de weekplanner',
    body: `<ol>
<li>Na de les tik je op <b>Huiswerk invoeren</b>: de datum van de les die je <b>net gehad</b> hebt (niet die van de volgende les; de week begint de dag erna en loopt tot de dag vóór de volgende les), de opgegeven stukken, de opmerkingen van de leraar en hoeveel minuten je per dag wil oefenen.</li>
<li>Met <b>Week plannen</b> verdeelt de app het werk over de dagen tot de volgende les: eerst de les-intro en het ritme, dan zin per zin, dan de zinnen op tempo, dan alles aan elkaar, en op het einde een generale repetitie.</li>
<li>Elke taak heeft een knop <b>Start</b>: die opent het juiste stuk met de juiste zin, lagen en tempo. Ben je klaar, tik dan op <b>✓ Taak klaar</b> (of <b>← Vandaag</b> om terug te gaan).</li>
</ol>
<p>Een gemiste dag vangt de planner op door herhalingen te schrappen. Stukken die nog niet gekend zijn, komen de week erna terug.</p>`,
  },
  {
    id: 'oefenen', title: 'Oefenen: een stuk spelen',
    body: `<dl>
<dt>Stuk kiezen</dt><dd>Tik op de titel bovenaan voor de lijst: eerst het huiswerk van deze week, dan per deel en per les (tik op een lesnummer of een les om ze open te klappen). Een status kiezen of het vergrootglas (titel of tracknummer) zoekt in alle delen.</dd>
<dt>Afspelen ${ico.play}</dt><dd>De grote knop start en stopt. De cursor en de tellen lopen mee over de partituur.</dd>
<dt>Boek-track en Trompet</dt><dd><b>Boek-track</b> speelt de opname uit het boek (begeleiding en trompet). <b>Trompet</b> speelt de melodie met de klank van de app. Zet ze aan of uit, apart of samen; met beide uit hoor je enkel de metronoom.</dd>
<dt>Tempo − en +</dt><dd>Trager of sneller, in stappen van 5 %. De opname blijft op dezelfde toonhoogte.</dd>
<dt>Aftellen (drie bolletjes)</dt><dd>Vooraf aftellen, zoals in het boek, ook vóór een zin (een zin telt enkel de eerste keer af, de herhalingen volgen meteen). Hoe lang, stel je in bij Metronoom.</dd>
<dt>Herhalen (twee pijlen)</dt><dd>De zin of het stuk blijft opnieuw spelen.</dd>
</dl>`,
  },
  {
    id: 'zinnen', title: 'Zinnen en het verloop',
    body: `<p>Oefen een stuk in kleine stukjes:</p>
<ul>
<li><b>Sleep</b> over een paar maten op de partituur: dat wordt een zin. De rest wordt grijs, en de zin speelt in een lus.</li>
<li><b>Tik</b> op een maat: het stuk speelt vanaf daar.</li>
<li>In de rij <b>maatnummers</b> boven de partituur maak je een zin met twee tikken: de eerste en de laatste maat.</li>
<li>Het groepje <b>Zin</b> toont je zinnen; <b>Hele stuk</b> brengt je terug naar het volledige stuk.</li>
</ul>
<p>Het <b>verloop</b> boven de maatnummers toont hoe het stuk loopt, in blokken (Intro, A, A′, B, ...) met daartussen hoe je er komt: herhaling, volta, D.C., D.S. of Coda. Tik op een blok om daar te beginnen. Op de partituur geven genummerde labels de sprongen aan: <b>1 ↩</b> waar je vertrekt, <b>▸1</b> waar je verdergaat.</p>`,
  },
  {
    id: 'groepjes', title: 'De groepjes rechts',
    body: `<dl>
<dt>Lagen</dt><dd>Extra hulp op de partituur: <b>Ritme</b> (enkel het ritme, alles op één lijn), <b>Notennamen</b> (do re mi, of c d e: daaronder kies je de schrijfwijze, die geldt in de hele app), <b>Tellen</b> (1 2 3 4, met <b>&amp;</b> ook de halve tellen). De tel die klinkt, licht op.</dd>
<dt>Weergave</dt><dd><b>Maatnummers</b>, <b>Verloop</b> (schema en sprongen), <b>Uitgeklapt</b> (alle herhalingen en sprongen voluit geschreven, in de volgorde waarin je speelt), <b>Articulatie</b> (bogen en punten in kleur) en <b>Dynamiek</b> (p, mf, f groot, met een band van zacht naar luid).</dd>
<dt>Vingers</dt><dd>Vingerzettingen: uit, enkel de moeilijke, of alle. Met <b>Noten markeren</b> tik je zelf noten aan die je lastig vindt; die krijgen overal in het stuk dezelfde kleur.</dd>
<dt>Solo</dt><dd>Enkel bij stukken met solomaten: schrijf je eigen solo (zie verder).</dd>
<dt>Duet</dt><dd>Enkel bij duetten: kies welke stem jij speelt, de app speelt de andere.</dd>
<dt>Opdracht</dt><dd>De opdrachten uit het boek bij dit stuk, zoals notennamen benoemen of komma's (ademhalingen) zetten. Bij een luister- of klapoefening (Luisterquiz, Kleur de klap) toont <b>Oplossing</b> het antwoord uit het boek: de juiste noten in het groen.</dd>
<dt>Metronoom</dt><dd>Tik op de <b>maat</b> en tik op het <b>ritme</b> van de noten, elk met een eigen volume, en het volume van de klank. Verder: hoe lang het <b>aftellen</b> duurt (zoals het boek, 1 maat, 2 maten) en welke <b>trompetklank</b> de app gebruikt (A gegenereerd, B, C en D opnames van een echte trompet).</dd>
</dl>`,
  },
  {
    id: 'status', title: 'Status en oefentijd',
    body: `<p>De knop met het bolletje rechts van het vergrootglas toont waar je staat met een stuk. Tik erop om de status te veranderen:</p>
<p class="hstat"><span><i class="dot s0"></i>Nieuw</span> <span><i class="dot s1"></i>Ontdekken</span> <span><i class="dot s2"></i>Aanleren</span> <span><i class="dot s3"></i>Verfijnen</span> <span><i class="dot s4"></i>Gekend</span></p>
<p>In hetzelfde venster zie je hoe lang en hoe vaak je het stuk al geoefend hebt. De oefentijd stopt vanzelf na 5 minuten niets doen of als het scherm uitgaat. De weekplanner houdt rekening met de status.</p>`,
  },
  {
    id: 'les', title: 'Les en echo-oefeningen',
    body: `<p>Het tabblad <b>Les</b> toont per les de nieuwe noten (met vingerzetting en klank), de nieuwe begrippen en de woordenlijst.</p>
<p>Bij een <b>echo-oefening</b> speelt een trompet twee maten voor en laat ze twee maten open om na te spelen. De noten zijn verborgen: de oefening is net om op het gehoor te spelen. Met <b>Toon de noten</b> zie je de oplossing.</p>`,
  },
  {
    id: 'speciaal', title: 'Solo, duetten en opdrachten',
    body: `<dl>
<dt>Solo</dt><dd>Tik op de notenbalk in een solomaat om een noot te zetten; nog eens tikken op dezelfde noot geeft een andere duur. Kies de tonen die je mag gebruiken: <b>Boek</b> (het kader uit het boek), <b>Geleerd</b> of <b>Toonladder</b>. <b>Voorbeeld</b> maakt een voorbeeldsolo om van te vertrekken. <b>Klaar</b> sluit de editor; je solo speelt mee met het stuk.</dd>
<dt>Duet en klapduet</dt><dd>Jouw stem staat bovenaan. Zet <b>Trompet</b> uit om ze zelf te spelen. Bij een klapduet kun je met <b>Meetikken</b> je ritme tikken (op de knop, op de partituur of met Enter) en zien hoe goed het klopt.</dd>
<dt>Opdrachten</dt><dd>Een quiz met notennamen, of zelf kiezen waar je ademt. Het resultaat wordt bewaard.</dd>
<dt>Klap- en luisteroefeningen</dt><dd>Het ritme staat op één lijn, zoals in het boek, en enkel de <b>Boek-track</b> staat aan: klap of luister mee. Bij een opdracht zoals <b>Kleur de klap</b> of de <b>Luisterquiz</b> toont <b>Opdracht &gt; Oplossing</b> het antwoord.</dd>
</dl>`,
  },
  {
    id: 'toestellen', title: 'Offline en meerdere toestellen',
    body: `<p>Zet de app op je beginscherm (in de browser: <i>Toevoegen aan startscherm</i>). Met <b>Offline beschikbaar maken</b> onderaan het tabblad Vandaag werkt ze ook zonder internet, met de opnames.</p>
<p>Je status, zinnen, weekplan en oefentijd worden per account gelijk gehouden tussen je toestellen. Het bolletje bij het logo toont hoe dat loopt: <span class="hsync"><i class="ok"></i>gesynchroniseerd</span> <span class="hsync"><i class="busy"></i>bezig</span> <span class="hsync"><i class="off"></i>geen verbinding</span> (wordt later bijgewerkt).</p>`,
  },
]

const DEMO_NOTE = `<p class="hdemo">Dit is de <b>demo</b>, met één eigen voorbeeldstuk (<i>Zonnige wandeling</i>) en zonder materiaal uit het boek. Met een account kom je in de echte app.</p>`

const ABOUT = `<section id="h-over" class="hsec over">
<h3>Over deze app</h3>
<p>${CREDITS_HTML}</p>
<p>${LICENSE_HTML}</p>
<p class="small">Gebruikt: <a href="https://www.verovio.org" target="_blank" rel="noopener">Verovio</a> (LGPL-3.0) om de partituur te tekenen. Trompetklanken B, C en D: <a href="https://github.com/gleitz/midi-js-soundfonts" target="_blank" rel="noopener">midi-js-soundfonts</a> (Benjamin Gleitzman), uit FluidR3_GM (Frank Wen, CC BY 3.0), Musyng Kite (CC BY-SA 3.0) en FatBoy (CC BY-SA 3.0).</p>
<p class="small">Broncode: <a href="https://github.com/steemandavid/HorenLezenSpelen-app" target="_blank" rel="noopener">github.com/steemandavid/HorenLezenSpelen-app</a></p>
</section>`

let dlg: HTMLDialogElement | null = null

function build(demo: boolean): HTMLDialogElement {
  const d = document.createElement('dialog')
  d.id = 'helpDlg'
  d.setAttribute('aria-labelledby', 'helpTitle')
  const toc = [...SECTIONS.map((s) => `<a href="#h-${s.id}">${s.title}</a>`), '<a href="#h-over">Over deze app</a>'].join('')
  d.innerHTML = `<div class="hhead"><h2 id="helpTitle">Help</h2><button class="hclose" aria-label="Sluiten" title="Sluiten">✕</button></div>
<div class="hbody">
${demo ? DEMO_NOTE : ''}
<nav class="htoc" aria-label="Inhoud">${toc}</nav>
${SECTIONS.map((s) => `<section id="h-${s.id}" class="hsec"><h3>${s.title}</h3>${s.body}</section>`).join('\n')}
${ABOUT}
</div>`
  d.querySelector('.hclose')!.addEventListener('click', () => d.close())
  d.addEventListener('click', (e) => { if (e.target === d) d.close() }) // tik naast het venster
  d.querySelector('.htoc')!.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a')
    if (!a) return
    e.preventDefault()
    d.querySelector(a.getAttribute('href')!)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  document.body.appendChild(d)
  return d
}

export function openHelp(demo: boolean) {
  dlg ??= build(demo)
  dlg.showModal()
  dlg.querySelector('.hbody')!.scrollTop = 0
}
