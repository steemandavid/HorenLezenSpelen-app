import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { fingering, solfege, specialReason } from './music'
import { frac, type Piece } from './types'
import { BeatLayer, type BeatMode, readRests } from './beats'

export interface LayerOptions {
  rhythm: boolean // rhythm only: one line, no pitches, counting below
  names: boolean // do-re-mi names below the notes
  fingering: 'off' | 'special' | 'all'
  colorSpecial: boolean
  bookLayout: boolean // keep the book's line breaks
  beats: BeatMode // visible metronome under the staff
  numbers: boolean // measure numbers above the staff
  articulation: boolean // slurs and dots in their own colours
  dynamics: boolean // p / mf / f big and in colour, band behind the notes
  zoom: number // 30..70
}

let tkPromise: Promise<VerovioToolkit> | null = null
export function toolkit(): Promise<VerovioToolkit> {
  if (!tkPromise) tkPromise = createVerovioModule().then((m) => new VerovioToolkit(m))
  return tkPromise
}

/** Counting label for a note: count at its onset plus the beats it holds, e.g. "1", "&", "1 2". */
function countLabel(pos: number, dur: number, beatUnit: number, offsetBeats: number): string {
  const out: string[] = []
  const half = beatUnit / 2
  for (let t = pos; t < pos + dur - 1e-6; t += half) {
    const beat = Math.floor(t / beatUnit + 1e-6)
    const inBeat = t - beat * beatUnit
    const label = Math.abs(inBeat) < 1e-6 ? String(beat + 1 + offsetBeats) : Math.abs(inBeat - half) < 1e-6 ? '&' : ''
    if (t === pos || Math.abs(inBeat) < 1e-6) out.push(label)
  }
  return out.filter(Boolean).join(' ')
}

export class ScoreView {
  private tk!: VerovioToolkit
  private xml = ''
  piece!: Piece
  userMarks = new Set<number>()
  readonly beats = new BeatLayer()
  private rests: import('./types').Rest[] = []
  private tap: number | null = null // measure index of the first tap of a custom phrase: it gets a frame
  onNoteClick: ((noteId: string, measureIdx: number) => void) | null = null
  onMeasureClick: ((measureIdx: number) => void) | null = null

  constructor(private el: HTMLElement) {
    el.addEventListener('click', (e) => this.handleClick(e))
  }

  async load(piece: Piece, xml: string) {
    this.tk = await toolkit()
    this.piece = piece
    this.xml = xml
    // rests are not in the content JSON: read them here, the player needs them for the cursor
    piece.rests = readRests(new DOMParser().parseFromString(xml, 'application/xml'), piece)
    this.rests = piece.rests
  }

  private transform(o: LayerOptions): string {
    const doc = new DOMParser().parseFromString(this.xml, 'application/xml')
    doc.querySelectorAll('part-name').forEach((pn) => pn.setAttribute('print-object', 'no'))
    const notesById = new Map(this.piece.notes.map((n) => [n.id, n]))
    if (o.rhythm) {
      for (const clef of Array.from(doc.querySelectorAll('clef'))) {
        clef.innerHTML = '<sign>percussion</sign>'
        const sd = doc.createElement('staff-details')
        sd.innerHTML = '<staff-lines>1</staff-lines>'
        clef.after(sd)
      }
      doc.querySelectorAll('fifths').forEach((f) => (f.textContent = '0'))
      doc.querySelectorAll('transpose').forEach((t) => t.remove())
      doc.querySelectorAll('accidental').forEach((a) => a.remove())
      doc.querySelectorAll('slur').forEach((s) => s.remove())
      doc.querySelectorAll('note > pitch').forEach((p) => {
        const u = doc.createElement('unpitched')
        u.innerHTML = '<display-step>E</display-step><display-octave>4</display-octave>'
        p.replaceWith(u)
      })
      doc.querySelectorAll('note > stem').forEach((s) => (s.textContent = 'up'))
    }
    for (const noteEl of Array.from(doc.querySelectorAll('note[id]'))) {
      const n = notesById.get(noteEl.getAttribute('id')!)
      if (!n) continue
      const lyricTexts: string[] = []
      // the written count "1 & 2 &" only without the Tellen layer: that layer shows the same counts
      if (o.rhythm && o.beats === 'off') {
        const m = this.piece.measures[n.measure]
        const beatUnit = 4 / m.beatType
        const offset = m.pickup ? m.beats - Math.round(frac(m.length) / beatUnit) : 0
        lyricTexts.push(countLabel(frac(n.pos), frac(n.dur), beatUnit, offset))
      } else if (o.names && !n.tieStop) {
        lyricTexts.push(solfege(n))
      }
      const showFing =
        !o.rhythm && !n.tieStop &&
        (o.fingering === 'all' || (o.fingering === 'special' && specialReason(n, this.piece, this.userMarks)))
      if (showFing) {
        let nots = noteEl.querySelector('notations')
        if (!nots) { nots = doc.createElement('notations'); noteEl.appendChild(nots) }
        const tech = doc.createElement('technical')
        tech.innerHTML = `<fingering placement="above">${fingering(n.midi)}</fingering>`
        nots.appendChild(tech)
      }
      lyricTexts.forEach((txt, i) => {
        if (!txt) return
        const ly = doc.createElement('lyric')
        ly.setAttribute('number', String(i + 1))
        const syl = doc.createElement('syllabic'); syl.textContent = 'single'
        const text = doc.createElement('text'); text.textContent = txt // textContent: '&' must be escaped
        ly.append(syl, text)
        noteEl.appendChild(ly) // MusicXML order: ... notations, lyric
      })
    }
    // with the visible metronome the intro rests are spread out: every rest measure gets its own beats
    if (o.beats !== 'off') doc.querySelectorAll('measure-style').forEach((ms) => ms.parentElement?.remove())
    this.rests = readRests(doc, this.piece)
    return new XMLSerializer().serializeToString(doc)
  }

  render(o: LayerOptions) {
    const width = Math.max(300, this.el.clientWidth - 12)
    const zoom = width < 700 ? Math.round(o.zoom * 0.75) : o.zoom
    this.tk.setOptions({
      scale: zoom,
      pageWidth: Math.round((width * 100) / zoom),
      pageHeight: 60000,
      adjustPageHeight: true,
      adjustPageWidth: false, // the toolkit is shared with the lesson screen
      pageMarginBottom: 30,
      breaks: o.bookLayout ? 'encoded' : 'auto',
      header: 'none',
      footer: 'none',
      svgViewBox: false,
      lyricSize: 3.6,
      spacingSystem: 14,
      pageMarginLeft: 30,
      pageMarginRight: 30,
      pageMarginTop: 30,
    })
    this.tk.loadData(this.transform(o))
    let html = ''
    for (let p = 1; p <= this.tk.getPageCount(); p++) html += this.tk.renderToSVG(p)
    this.el.innerHTML = html
    this.beats.mode = o.beats
    this.beats.rhythm = o.rhythm
    this.beats.showNumbers = o.numbers
    this.beats.articulation = o.articulation
    this.beats.dynamics = o.dynamics
    // first measure with Verovio's own marks still visible, then hide its dynamics (css does the colouring)
    this.el.classList.toggle('dynam', false)
    this.beats.build(this.el.querySelector('svg')!, this.piece, this.rests)
    this.applyTap()
    this.el.classList.toggle('artic', o.articulation)
    this.el.classList.toggle('dynam', o.dynamics)
    // colour special notes
    if (o.colorSpecial && !o.rhythm) {
      for (const n of this.piece.notes) {
        const r = specialReason(n, this.piece, this.userMarks)
        if (r) this.el.querySelector(`#${n.id}`)?.classList.add('special', `special-${r}`)
      }
    }
  }

  /** Frame the measure that was tapped as the start of a custom phrase (null = none). */
  setTapMeasure(measureIdx: number | null) {
    this.tap = measureIdx
    this.applyTap()
  }

  private applyTap() {
    this.el.querySelectorAll('rect.taprect').forEach((e) => e.remove())
    if (this.tap === null) return
    const m = this.el.querySelector(`g.measure#m${this.tap}`) as SVGGElement | null
    const notes = m?.querySelector('g.layer')
    if (!m || !notes) return
    const ys = [...m.querySelectorAll('g.staff > path')]
      .map((p) => Number((/^M\s*[-\d.]+\s+([-\d.]+)/.exec(p.getAttribute('d') ?? '')?.[1] ?? NaN)))
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    if (ys.length < 2) return
    const ls = ys[1] - ys[0]
    const box = m.getBBox()
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    r.setAttribute('class', 'taprect')
    r.setAttribute('x', String(box.x + ls * 0.2))
    r.setAttribute('y', String(ys[0] - ls * 1.6))
    r.setAttribute('width', String(box.width - ls * 0.4))
    r.setAttribute('height', String(ys[ys.length - 1] - ys[0] + ls * 3.2))
    notes.insertBefore(r, notes.firstChild)
  }

  noteEl(id: string): Element | null {
    return this.el.querySelector(`g#${id}`)
  }

  /** Highlight the currently sounding note or rest. */
  setCurrent(id: string | null) {
    this.el.querySelectorAll('g.note.current, g.rest.current, g.mRest.current').forEach((e) => e.classList.remove('current'))
    if (!id) return
    const e = this.noteEl(id)
    if (e) {
      e.classList.add('current')
      const r = e.getBoundingClientRect()
      const c = this.el.getBoundingClientRect()
      if (r.top < c.top + 40 || r.bottom > c.bottom - 40) {
        this.el.scrollBy({ top: r.top - c.top - c.height / 3, behavior: 'smooth' })
      }
    }
  }

  /** Dim everything outside the given set of measure indices (selected phrase). */
  setFocus(measureIdx: Set<number> | null) {
    this.beats.setFocus(measureIdx)
    for (const n of [...this.piece.notes, ...(this.piece.rests ?? [])]) {
      const e = this.noteEl(n.id)
      if (!e) continue
      e.classList.toggle('dim', !!measureIdx && !measureIdx.has(n.measure))
    }
  }

  private handleClick(e: Event) {
    const t = e.target as Element
    const noteG = t.closest('g.note')
    if (noteG) {
      const n = this.piece.notes.find((x) => x.id === noteG.id)
      if (n) { this.onNoteClick?.(n.id, n.measure); return }
    }
    const mG = t.closest('g.measure')
    if (mG) {
      const first = mG.querySelector('g.note')
      const n = first && this.piece.notes.find((x) => x.id === first.id)
      if (n) this.onMeasureClick?.(n.measure)
    }
  }
}
