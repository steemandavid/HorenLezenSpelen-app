import createVerovioModule from 'verovio/wasm'
import { VerovioToolkit } from 'verovio/esm'
import { fingering, solfege, specialReason } from './music'
import { frac, type Piece } from './types'
import { BeatLayer, type BeatMode, readRests } from './beats'

export interface LayerOptions {
  flow?: boolean // Verloop (SPEC §4.6): jump badges on the score and the block overview (default on)
  rhythm: boolean // rhythm only: one line, no pitches, counting below
  names: boolean // do-re-mi names below the notes
  fingering: 'off' | 'special' | 'all'
  colorSpecial: boolean
  bookLayout: boolean // keep the book's line breaks
  beats: BeatMode // visible metronome under the staff
  numbers: boolean // measure numbers above the staff
  articulation: boolean // slurs and dots in their own colours
  dynamics: boolean // p / mf / f big and in colour, band behind the notes
  unrolled: boolean // repeats and jumps written out in playing order (unroll.ts; main.ts builds the piece)
  duetVoice?: 1 | 2 // a duet: the voice David plays (the cursor follows it; the staves stay as in the book)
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

/** A tap in a measure that can be edited (solo editor): where, in the measure's own coordinates. */
export interface EditHit {
  mi: number
  dia: number // staff position as a diatonic index (C4 = 28)
  x: number
  x0: number // where the notes of the measure can start (after clef, key and time signature)
  x1: number
  /** the notes and rests of the measure, in order, with position and length in sixteenths */
  items: { id: string; p: number; d: number; note: boolean; left: number; right: number }[]
}

export class ScoreView {
  private tk!: VerovioToolkit
  private xml = ''
  piece!: Piece
  userMarks = new Set<number>()
  readonly beats = new BeatLayer()
  private rests: import('./types').Rest[] = []
  private fit: { key: string; zoom: number } | null = null
  private tap: number | null = null // measure index of the first tap of a custom phrase: it gets a frame
  onNoteClick: ((noteId: string, measureIdx: number) => void) | null = null
  onMeasureClick: ((measureIdx: number) => void) | null = null
  /** measures that can be edited (solo editor on), null = not editing */
  editing: Set<number> | null = null
  onEditTap: ((hit: EditHit) => void) | null = null
  /** a special exercise (exerciseview.ts) takes the taps on the score: true = handled */
  onExerciseTap: ((e: MouseEvent) => boolean) | null = null
  /** while tapping along with a klapduet, a tap on the score is a beat, not a choice of measure */
  swallowClicks = false
  /**
   * Dragging over measures (wish of David, 2026-12-16): from the measure where the drag starts to the one
   * under the finger now (null: the drag was cancelled, e.g. the browser scrolls); done = the finger is
   * lifted. Return false when dragging does not choose measures now (solo editor, exercise, ...).
   * A drag that stays in one measure is a tap (onMeasureClick).
   */
  onMeasureDrag: ((from: number, to: number | null, done: boolean) => boolean | void) | null = null
  private drag: { from: number; to: number; moved: boolean; id: number } | null = null
  private eatClick = false // a tap or drag was just handled: the click of that same gesture is ignored

  constructor(private el: HTMLElement) {
    el.addEventListener('click', (e) => {
      if (this.eatClick) { this.eatClick = false; return }
      this.handleClick(e)
    })
    el.addEventListener('pointerdown', (e) => {
      this.drag = null
      this.eatClick = false // a new gesture
      if (this.swallowClicks || this.editing || e.button > 0) return
      const m = this.measureAt(e.clientX, e.clientY)
      if (m !== null) this.drag = { from: m, to: m, moved: false, id: e.pointerId }
    })
    el.addEventListener('pointermove', (e) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      const m = this.measureAt(e.clientX, e.clientY)
      if (m === null || m === d.to) return
      if (this.onMeasureDrag?.(d.from, m, false) === false) { this.drag = null; return }
      d.to = m
      d.moved = true
    })
    const end = (e: PointerEvent, cancelled: boolean) => {
      const d = this.drag
      if (!d || d.id !== e.pointerId) return
      this.drag = null
      if (!d.moved) {
        // a tap: handled here, not on the click (on a touchscreen the browser does not always send one)
        if (!cancelled) { this.eatClick = true; this.handleClick(e) }
        return
      }
      this.eatClick = true
      this.onMeasureDrag?.(d.from, cancelled ? null : d.to, true)
    }
    el.addEventListener('pointerup', (e) => end(e, false))
    el.addEventListener('pointercancel', (e) => end(e, true))
  }

  /** The measure (index) under a point of the screen, or null. */
  private measureAt(x: number, y: number): number | null {
    const m = document.elementFromPoint(x, y)?.closest('g.measure')
    if (!m || !this.el.contains(m) || !/^m\d+$/.test(m.id)) return null
    return Number(m.id.slice(1))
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
      // stems up; the lower voice of a duet down, so the two rhythms are easy to tell apart
      doc.querySelectorAll('note > stem').forEach((s) => (s.textContent = s.closest('part') === doc.querySelector('part') ? 'up' : 'down'))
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

  /**
   * Render the score as large as possible while the whole piece still fits on the screen
   * (wish of David, 2026-12-15: no scrolling while playing). A piece too long for that is drawn
   * at the normal size and scrolls along predictively (setCurrent).
   */
  render(o: LayerOptions) {
    const width = Math.max(300, this.el.clientWidth - 12)
    const height = this.el.clientHeight - 10
    const narrow = width < 700
    const base = narrow ? Math.round(o.zoom * 0.75) : o.zoom
    // never smaller than the normal size (wish of David, 2026-12-16: a long duet became unreadable);
    // a piece that does not fit at that size scrolls along
    const max = narrow ? 58 : 78, min = base
    const h = (x: string) => Number(/height="([\d.]+)px"/.exec(x)?.[1] ?? 0)
    // The zoom is chosen once per piece and screen size, with every layer that takes room switched on:
    // switching a layer on or off then never changes the zoom, so the staff does not jump.
    const key = `${this.piece.id}|${this.piece.measures.length}|${width}|${height}|${o.rhythm}|${o.bookLayout}`
    if (this.fit?.key !== key) {
      const all: LayerOptions = { ...o, names: true, fingering: 'all', beats: 'offbeats', numbers: true, articulation: true, dynamics: true }
      this.tk.setOptions(this.options(all, max, width))
      this.tk.loadData(this.transform(all))
      const extra = this.extraHeight(all)
      const fits = (z: number) => {
        this.tk.setOptions(this.options(all, z, width)); this.tk.redoLayout()
        return h(this.tk.renderToSVG(1)) + extra(z) <= height
      }
      let zoom = base
      if (height > 100) {
        let lo = min, hi = max
        zoom = 0
        while (lo <= hi) {
          const z = Math.floor((lo + hi) / 2)
          if (fits(z)) { zoom = z; lo = z + 1 } else hi = z - 1
        }
        if (!zoom) zoom = base
      }
      this.fit = { key, zoom }
    }
    this.tk.setOptions(this.options(o, this.fit.zoom, width))
    this.tk.loadData(this.transform(o))
    const svg = this.tk.renderToSVG(1)
    this.finish(o, svg)
  }

  /**
   * Room the layers of beats.ts add below the last system (tellen, dynamics letters, two legend
   * lines; see BeatLayer.build), in pixels per zoom: one staff space is 0.18 px per zoom percent.
   */
  private extraHeight(o: LayerOptions): (zoom: number) => number {
    const rows = (o.beats !== 'off' ? 3.1 : 0) + (o.articulation || o.dynamics ? 2.6 : 0) + (o.articulation ? 2 : 0) + (o.dynamics ? 2 : 0)
    return (zoom) => rows * 0.18 * zoom
  }

  private options(o: LayerOptions, zoom: number, width: number) {
    return {
      scale: zoom,
      pageWidth: Math.round((width * 100) / zoom),
      pageHeight: 60000,
      adjustPageHeight: true,
      adjustPageWidth: false, // the toolkit is shared with the lesson screen
      pageMarginBottom: 30,
      breaks: (o.bookLayout ? 'encoded' : 'auto') as 'encoded' | 'auto',
      header: 'none' as const,
      footer: 'none' as const,
      svgViewBox: false,
      lyricSize: 3.6,
      spacingSystem: 14,
      pageMarginLeft: 30,
      pageMarginRight: 30,
      pageMarginTop: 30,
    }
  }

  private finish(o: LayerOptions, html: string) {
    this.el.innerHTML = html
    this.beats.mode = o.beats
    this.beats.rhythm = o.rhythm
    this.beats.showNumbers = o.numbers
    this.beats.articulation = o.articulation
    this.beats.dynamics = o.dynamics
    this.beats.jumps = o.flow !== false
    // first measure with Verovio's own marks still visible, then hide its dynamics (css does the colouring)
    this.el.classList.toggle('dynam', false)
    this.beats.build(this.el.querySelector('svg')!, this.piece, this.rests)
    this.applyTap()
    this.markEditing()
    this.untangle()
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

  /**
   * Marks above the staff that collide are moved up until they are free (wish of David, 2026-12-15):
   * a measure number goes above a fingering, breath mark or text at the start of its measure, and of
   * two texts (e.g. "D.C. al Coda" and the coda sign, "Fine" and "solo") the later one goes above
   * the other. Texts close together side by side count as colliding too, so they stay readable.
   */
  private untangle() {
    const svg = this.el.querySelector('svg')
    if (!svg) return
    const FIXED = 'g.fing, g.breath, g.segno, g.fermata, g.dynam, text.dyntext, g.verse, g.voltaBracket, g.artic, g.note, g.slur, g.tie, g.jb'
    const TEXT = 'g.dir, g.tempo, g.coda, g.reh, g.repeatMark'
    const visible = (e: Element) => (e as SVGGraphicsElement).getBoundingClientRect().width > 0
    // "cresc." or "dim." printed over the end of a dynamic letter just before it: to the right, until free
    const dyn = [...svg.querySelectorAll('g.dynam')].filter(visible)
    for (const w of dyn.filter((e) => /cresc|dim/.test(e.textContent ?? ''))) {
      for (const d of dyn) {
        if (d === w || /cresc|dim/.test(d.textContent ?? '')) continue
        const rw = w.getBoundingClientRect(), rd = d.getBoundingClientRect()
        if (rd.left > rw.left || rd.right <= rw.left || Math.min(rw.bottom, rd.bottom) - Math.max(rw.top, rd.top) < 1) continue
        const ctm = (w as SVGGraphicsElement).getScreenCTM()
        if (ctm) w.setAttribute('transform', `${w.getAttribute('transform') ?? ''} translate(${(rd.right - rw.left + 3) / ctm.a} 0)`.trim())
      }
    }
    const fixed = [...svg.querySelectorAll(FIXED)].filter(visible)
    const texts = [...svg.querySelectorAll(TEXT)].filter(visible)
    const numbers = [...svg.querySelectorAll('g.mnumlayer g.mn')]
    const shift = new Map<Element, number>() // in screen pixels
    // a text with a symbol (the coda sign): the symbol's font box is far taller than the sign itself,
    // so the height is that of the words, the width that of everything
    const box = (e: Element) => {
      const r = e.getBoundingClientRect()
      const words = [...e.querySelectorAll('tspan.text')].map((t) => t.getBoundingClientRect()).filter((x) => x.width > 0)
      if (!words.length || !e.querySelector('tspan.symbol')) return r
      return { left: r.left, right: r.right, top: Math.min(...words.map((w) => w.top)), bottom: Math.max(...words.map((w) => w.bottom)) }
    }
    const rect = (e: Element) => {
      const r = box(e)
      const dy = shift.get(e) ?? 0
      return { left: r.left, right: r.right, top: r.top - dy, bottom: r.bottom - dy }
    }
    const hits = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>, gapX: number) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > -gapX && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    // first the numbers (they give way to the marks at the notes only), then the texts (they give way
    // to those marks, to the numbers and to the texts before them)
    for (let round = 0; round < 12; round++) {
      let moved = false
      const group = round < 6 ? numbers : texts
      for (const a of group) {
        const isNum = numbers.includes(a)
        const others = isNum ? [...fixed, ...numbers.filter((n) => n !== a)] : [...fixed, ...numbers, ...texts.slice(0, texts.indexOf(a))]
        for (const b of others) {
          if (a.contains(b) || b.contains(a)) continue
          const ra = rect(a), rb = rect(b)
          // texts side by side need some room between them; a number only needs not to touch
          const gap = !isNum && texts.includes(b) ? 6 : 0
          if (!hits(ra, rb, gap)) continue
          if (isNum && numbers.includes(b) && rb.top <= ra.top) continue // two numbers: the upper one moves
          const dy = ra.bottom - rb.top + 2
          if (dy <= 0) continue
          shift.set(a, (shift.get(a) ?? 0) + dy)
          moved = true
        }
      }
      if (!moved) { if (round >= 6) break; round = 5 } // numbers done: on to the texts
    }
    let top = Infinity
    for (const [e, dy] of shift) {
      const ctm = (e as SVGGraphicsElement).getScreenCTM()
      if (!ctm || !dy) continue
      const units = dy / ctm.d
      const prev = e.getAttribute('transform') ?? ''
      e.setAttribute('transform', `${prev} translate(0 ${-units})`.trim())
      top = Math.min(top, e.getBoundingClientRect().top)
    }
    // a mark moved above the top of the score: room above it, so that nothing is cut off
    const over = svg.getBoundingClientRect().top - top
    svg.style.overflow = 'visible'
    svg.querySelectorAll('svg').forEach((inner) => (inner.style.overflow = 'visible')) // Verovio's inner svg clips too
    svg.style.marginTop = over > 0 ? `${Math.ceil(over + 4)}px` : ''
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
      this.followSystem(e)
    }
  }

  /**
   * Predictive scrolling: as soon as the cursor enters a staff line, the next line must already be
   * completely visible (David reads ahead). If it is not, the current line moves to the top.
   */
  private followSystem(e: Element) {
    const sys = e.closest('g.system')
    if (!sys || this.el.scrollHeight <= this.el.clientHeight) return
    const c = this.el.getBoundingClientRect()
    const r = sys.getBoundingClientRect()
    let next = sys.nextElementSibling
    while (next && !next.classList.contains('system')) next = next.nextElementSibling
    const nb = next?.getBoundingClientRect()
    const margin = 8
    const needed = r.top < c.top + margin || r.bottom > c.bottom || (nb && nb.bottom > c.bottom - margin)
    if (needed) this.el.scrollBy({ top: r.top - c.top - margin, behavior: 'smooth' })
  }

  /** Dim everything outside the given set of measure indices (selected phrase). */
  setFocus(measureIdx: Set<number> | null) {
    this.beats.setFocus(measureIdx)
    // the whole measure, not note by note: beams, slurs, ties, accidentals, dots, fingerings and
    // ledger lines are all drawn inside the measure and turn grey with it (wish of David, 2026-12-15)
    this.el.querySelectorAll<SVGGElement>('g.measure').forEach((m) => {
      m.classList.toggle('dim', !!measureIdx && !measureIdx.has(Number(m.id.slice(1))))
    })
    // a volta bracket is drawn before its measures (a "milestone"): grey when none of them is chosen
    this.el.querySelectorAll<SVGGElement>('g.ending').forEach((e) => {
      let any = false
      for (let n = e.nextElementSibling; n && !n.classList.contains('systemMilestoneEnd') && !n.classList.contains('ending'); n = n.nextElementSibling)
        if (n.classList.contains('measure') && !n.classList.contains('dim')) any = true
      e.classList.toggle('dim', !!measureIdx && !any)
    })
  }

  /** Staff lines of a measure: their x range and y positions (top first). */
  staffOf(m: SVGGElement) {
    const lines = [...m.querySelectorAll('g.staff > path')]
      .map((p) => /^M\s*([-\d.]+)\s+([-\d.]+)\s*L\s*([-\d.]+)/.exec(p.getAttribute('d') ?? ''))
      .filter((x): x is RegExpExecArray => !!x)
      .map((x) => ({ x0: Number(x[1]), y: Number(x[2]), x1: Number(x[3]) }))
      .sort((a, b) => a.y - b.y)
    if (lines.length < 5) return null
    return { x0: lines[0].x0, x1: lines[0].x1, top: lines[0].y, bottom: lines[4].y, ls: lines[1].y - lines[0].y }
  }

  /** Which editable measure a tap is in, and where (null: not in one). */
  editHit(clientX: number, clientY: number): EditHit | null {
    if (!this.editing) return null
    let best: { d: number; hit: EditHit } | null = null
    for (const mi of this.editing) {
      const m = this.el.querySelector<SVGGElement>(`g.measure#m${mi}`)
      const st = m && this.staffOf(m)
      const ctm = m?.getScreenCTM()
      if (!m || !st || !ctm) continue
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
      if (pt.x < st.x0 || pt.x > st.x1 || pt.y < st.top - 7 * st.ls || pt.y > st.bottom + 7 * st.ls) continue
      const d = Math.abs(pt.y - (st.top + st.bottom) / 2)
      if (best && best.d <= d) continue
      let x0 = st.x0
      m.querySelectorAll<SVGGraphicsElement>('g.clef, g.keySig, g.meterSig').forEach((g) => {
        const b = g.getBBox()
        x0 = Math.max(x0, b.x + b.width)
      })
      const items: EditHit['items'] = []
      const add = (id: string, pos: string, dur: string, note: boolean) => {
        const e = this.el.querySelector<SVGGraphicsElement>(`#${id}`)
        if (!e) return
        const b = (e.querySelector<SVGGraphicsElement>('g.notehead') ?? e).getBBox()
        items.push({ id, p: Math.round(frac(pos) * 4), d: Math.round(frac(dur) * 4), note, left: b.x, right: b.x + b.width })
      }
      for (const n of this.piece.notes) if (n.measure === mi) add(n.id, n.pos, n.dur, true)
      for (const r of this.rests) if (r.measure === mi) add(r.id, r.pos, r.dur, false)
      items.sort((a, b) => a.p - b.p)
      // a staff step is half a space; the top line is F5 (diatonic 5 * 7 + 3)
      const dia = 38 - Math.round((pt.y - st.top) / (st.ls / 2))
      best = { d, hit: { mi, dia: Math.max(24, Math.min(43, dia)), x: pt.x, x0: x0 + st.ls * 0.5, x1: st.x1 - st.ls * 0.3, items } }
    }
    return best?.hit ?? null
  }

  /** The solo editor: a light background behind the measures that can be edited, the chosen note marked. */
  private markEditing() {
    this.el.classList.toggle('editing', !!this.editing)
    this.el.querySelectorAll('rect.fillrect').forEach((e) => e.remove())
    if (!this.editing) return
    for (const mi of this.editing) {
      const m = this.el.querySelector<SVGGElement>(`g.measure#m${mi}`)
      const st = m && this.staffOf(m)
      const layer = m?.querySelector('g.layer')
      if (!m || !st || !layer) continue
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      r.setAttribute('class', 'fillrect')
      r.setAttribute('x', String(st.x0))
      r.setAttribute('y', String(st.top - st.ls * 2))
      r.setAttribute('width', String(st.x1 - st.x0))
      r.setAttribute('height', String(st.bottom - st.top + st.ls * 4))
      layer.insertBefore(r, layer.firstChild)
    }
  }

  /** Mark the note chosen in the solo editor (null = none). */
  setEditSelection(id: string | null) {
    this.el.querySelectorAll('g.esel').forEach((e) => e.classList.remove('esel'))
    if (id) this.noteEl(id)?.classList.add('esel')
  }

  private handleClick(e: Event) {
    if (this.swallowClicks || this.onExerciseTap?.(e as MouseEvent)) return
    if (this.editing) {
      const hit = this.editHit((e as MouseEvent).clientX, (e as MouseEvent).clientY)
      if (hit) this.onEditTap?.(hit)
      return
    }
    const t = e.target as Element
    const noteG = t.closest('g.note')
    if (noteG) {
      const n = this.piece.notes.find((x) => x.id === noteG.id)
      if (n) { this.onNoteClick?.(n.id, n.measure); return }
    }
    const mG = t.closest('g.measure')
    if (mG && /^m\d+$/.test(mG.id)) this.onMeasureClick?.(Number(mG.id.slice(1)))
  }
}
