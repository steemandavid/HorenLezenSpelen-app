import { fingering, letterToMidi, solfege } from './music'
import { openFeedback } from './feedback'
import { DEMO } from './demo'
import { dirOfDeel, deelOf, inDeel, lesName, lesText, trackNo } from './deel'
import type { Player } from './player'
import { toolkit } from './score'
import type { IndexEntry } from './types'

export interface Lesson {
  les: number
  pages: number[]
  newNotes: { note: string; book: string }[]
  concepts: { term: string; explain: string }[]
  /** echo exercises (SPEC §4.11): only a track, the tones it uses and the book's two questions */
  echo?: Echo[]
}

export interface Echo {
  track: number
  page: number
  tones: string[]
  time: string // the answer: '3/4' or '4/4'
  pickup: boolean // the answer: starts with a pickup?
}

/** "C#4" -> step/alter/octave */
function parseLetter(s: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(s)!
  return { step: m[1], alter: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, octave: Number(m[3]) }
}

const CHART = ['F#3', 'G3', 'Ab3', 'A3', 'Bb3', 'B3', 'C4', 'C#4', 'D4', 'Eb4', 'E4', 'F4', 'F#4', 'G4', 'Ab4', 'A4',
  'Bb4', 'B4', 'C5', 'C#5', 'D5', 'Eb5', 'E5', 'F5', 'F#5', 'G5', 'Ab5', 'A5', 'Bb5', 'B5', 'C6']

/** One-note score (whole note, fingering above) as SVG. */
async function noteSvg(letter: string): Promise<string> {
  const { step, alter, octave } = parseLetter(letter)
  const acc = alter === 1 ? 'sharp' : alter === -1 ? 'flat' : ''
  const xml = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name print-object="no">T</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time print-object="no"><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
<note><pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch><duration>4</duration><type>whole</type>${acc ? `<accidental>${acc}</accidental>` : ''}</note>
<barline location="right"><bar-style>none</bar-style></barline></measure></part></score-partwise>`
  const tk = await toolkit()
  tk.setOptions({ scale: 45, pageWidth: 500, pageHeight: 2000, adjustPageHeight: true, adjustPageWidth: true, header: 'none', footer: 'none',
    pageMarginLeft: 10, pageMarginRight: 10, pageMarginTop: 10, pageMarginBottom: 10, breaks: 'none' })
  tk.loadData(xml)
  return tk.renderToSVG(1)
}

export class LessonView {
  private lessons: Lesson[] = []
  private pieces: IndexEntry[] = []
  current = 0
  deel = 'deel1'
  onOpenPiece: ((id: string) => void) | null = null
  /** set while the lesson intro is opened as a task from the week plan */
  onTaskDone: (() => void) | null = null

  constructor(private el: HTMLElement, private player: Player) {}

  setData(lessons: Lesson[], pieces: IndexEntry[]) {
    this.lessons = lessons.sort((a, b) => a.les - b.les)
    this.pieces = pieces
    if (!this.current) this.current = Math.max(...pieces.map((p) => p.les), this.lessons[0]?.les ?? 1)
  }

  async show(les?: number) {
    if (les) this.current = les
    const L = this.lessons.find((l) => l.les === this.current)
    const opts = this.lessons.map((l) => `<option value="${l.les}" ${l.les === this.current ? 'selected' : ''}>${lesName(l.les)}</option>`).join('')
    const learned = this.lessons.filter((l) => l.les <= this.current)
    const newSet = new Set((L?.newNotes ?? []).map((n) => n.note))
    const learnedNotes = new Set(learned.flatMap((l) => l.newNotes.map((n) => n.note)))
    const pieces = this.pieces.filter((p) => p.les === this.current)
    const cards = await Promise.all((L?.newNotes ?? []).map(async (n) => {
      const midi = letterToMidi(n.note)!
      return `<div class="nn"><div class="svgwrap">${await noteSvg(n.note)}</div>
        <div class="name">${solfege(parseLetter(n.note))}</div><div class="book">in het boek: ${n.book}</div>
        <div class="fing">${fingering(midi)}</div>
        <button data-midi="${midi}">▶ Beluister</button></div>`
    }))
    const bar = this.onTaskDone
      ? `<div class="card note-box" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Taak: nieuwe noten en begrippen van ${lesText(this.current)}</b><span class="hint">Beluister elke nieuwe noot, speel ze na met de juiste vingerzetting.</span><button class="primary" id="lesTaskDone">✓ Taak klaar</button></div>`
      : ''
    this.el.innerHTML = bar + `
      <h2><select id="lesSel">${opts}</select>${L?.pages?.length ? ` <span class="hint">blz. ${L.pages.join('–')}</span>` : ''}${DEMO ? '' : '<button class="fbbtn" id="lesFb" title="Meld een fout in het lesmateriaal van deze les">Feedback</button>'}</h2>
      <h3>Nieuwe noten</h3>
      ${cards.length ? `<div class="newnotes">${cards.join('')}</div>` : '<p class="hint">Geen nieuwe noten in deze les.</p>'}
      <h3>Nieuwe begrippen</h3>
      ${L?.concepts.length ? `<table class="terms">${L.concepts.map((c) => `<tr><td>${c.term}</td><td>${c.explain}</td></tr>`).join('')}</table>` : '<p class="hint">Geen nieuwe begrippen in deze les.</p>'}
      <h3>Stukken in deze les</h3>
      ${pieces.length ? pieces.map((p) => `<div class="task"><div class="t-main"><div class="t-title">${p.title}</div><div class="t-detail">${p.track ? `Track ${trackNo(p.track)} · ` : ''}blz. ${p.page ?? '?'}</div></div>${DEMO ? '' : `<button class="fbmini" data-fb="${p.id}" title="Meld een fout in dit stuk" aria-label="Meld een fout in ${p.title}">!</button>`}<button class="start" data-piece="${p.id}">Oefenen</button></div>`).join('')
        : '<p class="hint">Nog geen stukken van deze les in de app (volgt uit de PDF-scan).</p>'}
      <h3>Woordenlijst tot en met ${lesText(this.current)}</h3>
      <table class="terms">${learned.flatMap((l) => l.concepts.map((c) => `<tr class="${l.les === this.current ? 'new' : ''}"><td>${c.term}</td><td>${c.explain} <span class="hint">(${lesText(l.les)})</span></td></tr>`)).join('')}</table>
      <h3>Vingerzettingen</h3>
      <p class="hint">Tik op een noot om ze te horen. Paars = nieuw in deze les, vet = al geleerd.</p>
      <div class="chart">${CHART.map((c) => {
        const midi = letterToMidi(c)!
        return `<div class="c ${newSet.has(c) ? 'isnew' : ''}" data-midi="${midi}"><b style="${learnedNotes.has(c) ? '' : 'font-weight:400'}">${solfege(parseLetter(c))}${parseLetter(c).octave >= 5 ? '′' : ''}</b><span>${fingering(midi)}</span></div>`
      }).join('')}</div>`
    this.el.querySelector<HTMLSelectElement>('#lesSel')!.onchange = (e) => this.show(Number((e.target as HTMLSelectElement).value))
    this.el.querySelectorAll<HTMLElement>('[data-midi]').forEach((b) => (b.onclick = () => this.player.preview(Number(b.dataset.midi))))
    this.el.querySelector<HTMLButtonElement>('#lesTaskDone')?.addEventListener('click', () => this.onTaskDone?.())
    this.el.querySelectorAll<HTMLElement>('[data-piece]').forEach((b) => (b.onclick = () => this.onOpenPiece?.(b.dataset.piece!)))
    const fb = (id = '') => openFeedback(this.current, pieces.map((p) => ({ id: p.id, title: p.title })), id)
    this.el.querySelector<HTMLButtonElement>('#lesFb')?.addEventListener('click', () => fb())
    this.el.querySelectorAll<HTMLElement>('[data-fb]').forEach((b) => (b.onclick = () => fb(b.dataset.fb!)))
  }
}

export const echoTrackUrl = (e: Echo, deel: string) => `audio/${dirOfDeel(deelOf(e.track), deel)}/track${String(inDeel(e.track)).padStart(2, '0')}.mp3`

/** The echo exercise: the track (it leaves room to play each bit back), the tones, the questions. */
export function echoCard(e: Echo, i: number, deel: string, heading = true, audio: 'player' | 'bar' | 'none' = 'player'): string {
  const tones = e.tones.map((t) => {
    const midi = letterToMidi(t)!
    return `<button class="etone" data-midi="${midi}"><b>${solfege(parseLetter(t))}${parseLetter(t).octave >= 5 ? '′' : ''}</b><small>${fingering(midi)}</small></button>`
  }).join('')
  const q = (name: string, label: string, vals: string[]) =>
    `<div class="eq" data-q="${name}"><span class="ql">${label}</span>${vals.map((v) => `<button data-v="${v}">${v}</button>`).join('')}<span class="res"></span></div>`
  return `${heading ? `<h3>Echo-oefening <span class="hint">track ${trackNo(e.track)} · blz. ${e.page}</span></h3>` : ''}
    <div class="echo card" data-echo="${i}">
      <p class="hint">Luister naar elk stukje en speel het na wanneer de trompet op de track zwijgt. Daarna: welke maatsoort, en begint het met een opmaat?</p>
      ${audio === 'player' ? `<audio controls preload="none" src="${echoTrackUrl(e, deel)}"></audio>`
        : audio === 'none' ? '' : '<div class="epos"><input type="range" id="echoPos" min="0" max="1000" value="0" aria-label="Plaats in de track" /><span id="echoTime">0:00</span></div>'}
      <div class="etones"><span class="ql">Gebruikte tonen</span>${tones}</div>
      ${q('time', 'Maatsoort', ['3/4', '4/4'])}
      ${q('pickup', 'Opmaat', ['ja', 'nee'])}
    </div>`
}

/** The answers of the echo cards in `root`, and the tone buttons. */
export function bindEcho(root: HTMLElement, list: Echo[], player: Player) {
  root.querySelectorAll<HTMLElement>('.echo [data-midi]').forEach((b) => (b.onclick = () => player.preview(Number(b.dataset.midi))))
  root.querySelectorAll<HTMLElement>('.echo[data-echo]').forEach((card) => {
    const e = list[Number(card.dataset.echo)]
    card.querySelectorAll<HTMLElement>('.eq').forEach((row) => {
      const right = row.dataset.q === 'time' ? e.time : e.pickup ? 'ja' : 'nee'
      let misses = 0
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => {
        const res = row.querySelector<HTMLElement>('.res')!
        if (b.dataset.v === right) {
          b.classList.add('right')
          row.querySelectorAll('button').forEach((x) => (x.disabled = true))
          res.textContent = misses ? 'Juist.' : 'Juist!'
          res.className = 'res ok'
          return
        }
        misses++
        b.classList.add('wrong')
        b.disabled = true
        res.textContent = row.dataset.q === 'time' ? 'Nog eens luisteren: tel mee met 1 2 3 of 1 2 3 4.' : 'Nog eens luisteren: valt de eerste noot op tel 1?'
        res.className = 'res bad'
      }))
    })
  })
}
