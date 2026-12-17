import type { Piece, Rest } from './types'
import { flowJumps } from './flow'
import { dynLevel } from './music'
import { frac } from './types'

/**
 * Visible metronome (SPEC §4.4): under every measure a row with one marker per beat,
 * at the horizontal place where the beat falls; "&" markers between them; a ring on the
 * notehead at every rhythm tick. Everything lights up from the same clock as the cursor.
 */

/** A tick of the current play slice, in quarter notes from the slice start (negative = count-in). */
export interface VisTick {
  kind: 'bar' | 'rhythm'
  t: number
  accent: boolean
  m: number // measure index, -1 for a count-in tick without a measure on the score
  j: number // beat inside the measure
  label?: string // count-in ticks only
  id?: string // rhythm ticks: note id
  countIndex?: number // position in the count-in of the book shown in the header ("Tel 1 2 3 4 | 1 2")
  beatUnit?: number // with countIndex: length of one beat in quarters
}

export type BeatMode = 'off' | 'beats' | 'offbeats'

const NS = 'http://www.w3.org/2000/svg'
const svgEl = <T extends SVGElement>(tag: string, attrs: Record<string, string | number> = {}): T => {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e as T
}

interface Geo {
  x0: number
  x1: number
  bottom: number
  len: number
  top: number // y of the top staff line
  staffH: number // distance between the top and the bottom staff line
  anchors: { pos: number; x: number }[] // notes and rests
}

/** The staff lines of a measure. A one-line staff (rhythm layer) gets a band as tall as half a staff. */
const staffLines = (m: Element, ls: number): { top: number; staffH: number } => {
  const ys = [...m.querySelectorAll('g.staff > path')]
    .map((p) => Number((/^M\s*[-\d.]+\s+([-\d.]+)/.exec(p.getAttribute('d') ?? '')?.[1] ?? NaN)))
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  return ys.length > 1 ? { top: ys[0], staffH: ys[ys.length - 1] - ys[0] } : { top: (ys[0] ?? 0) - 2 * ls, staffH: 4 * ls }
}

/** Colour of a dynamic mark, soft (green) to loud (red). */
const DYN_COLOR: Record<string, string> = { pp: '#1098ad', p: '#2f9e44', mp: '#74b816', mf: '#e8930c', f: '#d64545', ff: '#a61e4d' }
const dynColor = (mark: string): string => DYN_COLOR[mark] ?? '#e8930c'
/** Height of a line of the legend under the last system, in line spacings. */
const LEGEND_LINE = 2.0
/** Height of the row with the big dynamics letters under a staff, in line spacings. */
const DYN_ROW = 2.6
/** Colours of the articulation layer. */
const SLUR_COLOR = '#0ca678' // legato: notes bound together
const STACCATO_COLOR = '#d6336c' // short
const DOT_COLOR = '#7048e8' // the dot that lengthens a note

export class BeatLayer {
  private svg: SVGSVGElement | null = null
  mode: BeatMode = 'off'
  showRhythm = false
  rhythm = false // the rhythm layer is on: its written count is replaced by "&" markers
  showNumbers = true // layer: measure numbers above the staff
  articulation = false // layer: slurs, staccato dots and lengthening dots in their own colours, rings around the lengthening dots
  dynamics = false // layer: p / mf / f big and in colour, with a band behind the notes
  jumps = true // layer Verloop: numbered badges where the play order jumps (SPEC §4.6)
  private jumpsLayer: SVGGElement | null = null
  private piece!: Piece
  private layer: SVGGElement | null = null
  private byMeasure = new Map<number, SVGGElement>()
  private marks = new Map<string, SVGGElement>() // `b<measure>:<beat>` and `o<measure>:<beat>`
  private rings = new Map<string, SVGGElement>() // note id
  private lit = new Set<SVGElement>()
  private vis: VisTick[] = []
  private focus: Set<number> | null = null

  /** Draw the layer in the freshly rendered score. rests: the piece's rests with their position. */
  build(svg: SVGSVGElement, piece: Piece, rests: Rest[]) {
    this.svg = svg
    this.piece = piece
    this.lit.clear()
    this.layer?.remove()
    this.marks.clear()
    this.rings.clear()
    this.byMeasure.clear()
    this.numbers.clear()
    const measures = [...svg.querySelectorAll<SVGGElement>('g.measure')]
    if (!measures.length) return
    const ls = lineSpacing(svg)
    // the drawing is centred in a taller box (another height means another layer): keep it at the top,
    // so the staff does not move when a layer is switched
    svg.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMin meet')
    // measure numbers above the staff (a layer of their own), whether or not the beats are shown
    this.numbersLayer?.remove()
    this.numbersLayer = null
    if (this.showNumbers) this.numbersLayer = this.drawNumbers(svg, measures, piece, ls)
    this.jumpsLayer?.remove()
    this.jumpsLayer = this.jumps ? this.drawJumps(svg, measures, piece, ls) : null
    const notesById = new Map(piece.notes.map((n) => [n.id, n]))
    const restPos = new Map(rests.map((r) => [r.id, frac(r.pos)]))
    const geo = new Map<number, Geo>()
    const systemOf = new Map<number, Element>()
    measures.forEach((m, i) => {
      const mi = Number(m.id.slice(1))
      const box = m.getBBox()
      const lines = staffLines(m, ls)
      const anchors: Geo['anchors'] = []
      m.querySelectorAll('g.note').forEach((g0) => {
        const g = g0 as SVGGElement
        const n = notesById.get(g.id)
        const head = g.querySelector('g.notehead') as SVGGElement | null
        if (n && head) {
          const h = head.getBBox()
          anchors.push({ pos: frac(n.pos), x: h.x + h.width / 2 })
        }
      })
      m.querySelectorAll('g.rest').forEach((g0) => {
          const g = g0 as SVGGElement
        const pos = restPos.get(g.id)
        if (pos !== undefined) {
          const r = g.getBBox()
          anchors.push({ pos, x: r.x + r.width / 2 })
        }
      })
      anchors.sort((a, b) => a.pos - b.pos)
      geo.set(mi, { x0: box.x, x1: box.x + box.width, bottom: box.y + box.height, len: frac(piece.measures[mi].length), anchors, top: lines.top, staffH: lines.staffH })
      systemOf.set(mi, m.closest('g.system') ?? (svg as unknown as Element))
      // measures folded into a multi-rest: each gets its share of the width
      const multi = m.querySelector('.multiRest')
      if (multi) {
        const next = Number((measures[i + 1]?.id ?? 'm' + piece.measures.length).slice(1))
        const w = box.width / (next - mi)
        geo.get(mi)!.x1 = box.x + w
        for (let s = 1; mi + s < next; s++) {
          geo.set(mi + s, { x0: box.x + s * w, x1: box.x + (s + 1) * w, bottom: box.y + box.height, len: frac(piece.measures[mi + s].length), anchors: [], top: lines.top, staffH: lines.staffH })
          systemOf.set(mi + s, systemOf.get(mi)!)
        }
      }
    })
    if (!geo.size) return
    // dynamics: a band behind the notes and big letters in a row of their own under the staff
    // the row of beats per system, right under the lowest content (lyrics)
    const beatRow = new Map<Element, number>()
    for (const [mi, g] of geo) {
      const s = systemOf.get(mi)!
      beatRow.set(s, Math.max(beatRow.get(s) ?? 0, g.bottom + ls * 0.25))
    }
    // the big dynamics letters go under the beats: switching the layer never moves anything above it
    const dynSystems = this.dynamics ? this.drawDynamics(svg, measures, geo, piece, ls, beatRow) : new Set<Element>()
    if (this.articulation) this.drawDotRings(svg, measures, ls)
    // what the colours mean, under the last system (it scrolls along and pushes nothing aside).
    // Fixed order, so that switching a layer never moves anything of another layer:
    // beats, dynamics letters, legend (Articulatie, then Dynamiek).
    // The row of the letters stays free as long as one of both layers is on.
    const beatsH = this.mode !== 'off' ? 3.1 : 0
    const legendAt = beatsH + (this.articulation || this.dynamics ? DYN_ROW : 0)
    const legendLines =
      (this.articulation ? this.drawLegend(svg, measures, geo, systemOf, ls, legendAt, 'artic') : 0) +
      (this.dynamics ? this.drawLegend(svg, measures, geo, systemOf, ls, legendAt + (this.articulation ? LEGEND_LINE : 0), 'dyn') : 0)
    // the rows hang below the last system: make room for them, in css pixels (ls is in svg units)
    const scale = measures[0].getBoundingClientRect().width / measures[0].getBBox().width
    const rows = legendAt + legendLines * LEGEND_LINE
    svg.setAttribute('height', String(Math.round(svg.getBoundingClientRect().height + ls * scale * rows)))
    if (this.mode === 'off') return

    const layer = svgEl<SVGGElement>('g', { class: 'beatlayer', 'font-size': ls })

    // one row of beats per system, below the lowest measure content (lyrics)
    const rowY = beatRow

    for (const [mi, g] of geo) {
      const m = piece.measures[mi]
      const u = 4 / m.beatType
      const beats = m.beatsActual
      const off = m.pickup ? m.beats - beats : 0
      const grp = svgEl<SVGGElement>('g', { 'data-m': mi })
      for (let j = 0; j < beats; j++) {
        const x = xAt(g, j * u, ls)
        // keyed by the real beat number, so a pickup measure ("3 4") matches the ticks of the player
        grp.appendChild(this.marker(`b${mi}:${j + off}`, x, rowY.get(systemOf.get(mi)!)!, ls, String(j + off + 1), j + off === 0))
        // "&" markers: when asked for, and always in the rhythm layer, where they replace the written count "1 & 2 &"
        if ((this.mode === 'offbeats' || this.rhythm) && u === 1 && j * u + 0.5 < g.len) {
          grp.appendChild(this.marker(`o${mi}:${j + off}`, xAt(g, j * u + 0.5, ls), rowY.get(systemOf.get(mi)!)!, ls, '&', false, true))
        }
      }
      layer.appendChild(grp)
      this.byMeasure.set(mi, grp)
    }
    if (this.showRhythm) {
      const ring = svgEl<SVGGElement>('g', { class: 'rings' })
      for (const m of measures) {
        m.querySelectorAll('g.note').forEach((g0) => {
          const g = g0 as SVGGElement
          const n = notesById.get(g.id)
          const head = g.querySelector('g.notehead') as SVGGElement | null
          if (!n || n.tieStop || !head) return
          const h = head.getBBox()
          const cx = h.x + h.width / 2, cy = h.y + h.height / 2
          const e = svgEl<SVGGElement>('g', { class: 'rr', 'data-id': n.id })
          // white gap first, so the ring also stands out on an orange (marked) note
          e.appendChild(svgEl('ellipse', { class: 'w', cx, cy, rx: ls * 0.8, ry: ls * 0.58 }))
          e.appendChild(svgEl('ellipse', { cx, cy, rx: ls * 0.8, ry: ls * 0.58 }))
          ring.appendChild(e)
          this.rings.set(n.id, e)
        })
      }
      layer.appendChild(ring)
    }
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
    this.layer = layer
    this.applyFocus()
    this.update(this.lastQ)
  }

  /**
   * Dynamics layer (SPEC §4.3): a coloured band behind the notes for as long as each mark holds
   * (light is soft, dark is loud), and the marks p / mf / f big and in colour in a row under the beats
   * (or under the notes without the beats layer), so that switching this layer moves nothing.
   * Verovio's own small marks are hidden by css (#score.dynam). Returns the systems that got a row.
   * The band follows the marks as printed, from the first note onwards.
   */
  private drawDynamics(svg: SVGSVGElement, measures: SVGGElement[], geo: Map<number, Geo>, piece: Piece, ls: number, beatRow: Map<Element, number>): Set<Element> {
    const layer = svgEl<SVGGElement>('g', { class: 'dynlayer' })
    const systemOf = (m: Element) => m.closest('g.system') ?? (svg as unknown as Element)
    // the lowest content of every system: the letters of a system share one baseline.
    // Under the row of beats when that is shown (so the beats never move), otherwise right under the notes
    const beatsOn = this.mode !== 'off'
    const measureEl = new Map(measures.map((m) => [Number(m.id.slice(1)), m]))
    const rowY = new Map<Element, number>()
    for (const [mi, g] of geo) {
      const m = measureEl.get(mi)
      if (!m) continue
      const s = systemOf(m)
      const top = beatsOn ? (beatRow.get(s) ?? 0) + ls * 3.1 : g.bottom + ls * 0.3
      rowY.set(s, Math.max(rowY.get(s) ?? 0, top))
    }
    const systems = new Set<Element>()
    let level: number | null = null
    let color = ''
    for (const m of measures) {
      const mi = Number(m.id.slice(1))
      const g = geo.get(mi)
      const printed = piece.measures[mi]?.dynamics ?? []
      const drawn = [...m.querySelectorAll('g.dynam')]
      if (!g || drawn.length !== printed.length) continue
      const marks = drawn.map((d, i) => {
        const b = (d as SVGGElement).getBBox()
        return { x: b.x + b.width / 2, text: printed[i].mark }
      })
      // the band runs from one mark to the next (possibly in a later measure)
      let start = g.x0
      for (const mk of marks) {
        if (level !== null && mk.x > start) band(m, start, mk.x, g, color, level)
        level = dynLevel(mk.text)
        color = dynColor(mk.text)
        start = mk.x
      }
      if (level !== null && g.x1 > start) band(m, start, g.x1, g, color, level)
      if (!marks.length) continue
      const s = systemOf(m)
      systems.add(s)
      for (const mk of marks) {
        const t = svgEl<SVGTextElement>('text', { class: 'dyntext', x: mk.x, y: (rowY.get(s) ?? 0) + ls * 1.55, 'font-size': ls * 2.1, fill: dynColor(mk.text), 'data-m': mi })
        t.textContent = mk.text
        t.dataset.mark = mk.text
        layer.appendChild(t)
      }
    }
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
    // a big letter under a staff can reach a jump badge above the next one: it moves aside to the right
    const badges = [...svg.querySelectorAll<SVGGraphicsElement>('g.jb')].map((b) => b.getBBox())
    layer.querySelectorAll<SVGTextElement>('text.dyntext').forEach((t) => {
      const r = t.getBBox()
      for (const b of badges) {
        if (r.x < b.x + b.width && b.x < r.x + r.width && r.y < b.y + b.height && b.y < r.y + r.height) {
          t.setAttribute('x', String(Number(t.getAttribute('x')) + (b.x + b.width - r.x) + ls * 0.3))
          break
        }
      }
    })
    return systems
  }

  /**
   * Articulation layer (SPEC §4.3): rings around the dots that lengthen a note, so they can not be
   * mistaken for staccato dots. The colours themselves are css (#score.artic).
   */
  private drawDotRings(svg: SVGSVGElement, measures: SVGGElement[], ls: number) {
    const layer = svgEl<SVGGElement>('g', { class: 'dotlayer' })
    for (const m of measures) {
      const mi = m.id.slice(1)
      m.querySelectorAll('g.dots ellipse').forEach((e) => {
        const cx = Number(e.getAttribute('cx')), cy = Number(e.getAttribute('cy'))
        layer.appendChild(svgEl('ellipse', { class: 'w', cx, cy, rx: ls * 0.46, ry: ls * 0.46, 'data-m': mi }))
        layer.appendChild(svgEl('ellipse', { class: 'ring', cx, cy, rx: ls * 0.46, ry: ls * 0.46, 'data-m': mi }))
      })
    }
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
  }

  /**
   * Legend of the layers Articulatie and Dynamiek, as svg text with swatches under the last system
   * (so the staff does not move when a layer is switched on). Returns the number of lines.
   */
  private drawLegend(svg: SVGSVGElement, measures: SVGGElement[], geo: Map<number, Geo>, systemOf: Map<number, Element>, ls: number, rowsBefore: number, which: 'artic' | 'dyn'): number {
    const lines: { kind: string; text: string }[][] = []
    lines.push(
      which === 'artic'
        ? [
            { kind: 'slur', text: 'boog: legato, noten gebonden' },
            { kind: 'stacc', text: 'punt boven of onder de noot: staccato, kort' },
            { kind: 'dot', text: 'punt met ring naast de noot: noot langer' },
          ]
        : [{ kind: 'p', text: 'p: zacht' }, { kind: 'mf', text: 'mf: middel' }, { kind: 'f', text: 'f: luid' }, { kind: 'plain', text: 'de band achter de noten toont hoe luid' }],
    )
    const last = systemOf.get(Number(measures[measures.length - 1].id.slice(1)))!
    let bottom = -Infinity
    let x0 = Infinity
    for (const [mi, g] of geo) {
      if (systemOf.get(mi) !== last) continue
      bottom = Math.max(bottom, g.bottom)
      x0 = Math.min(x0, g.x0)
    }
    const rows = rowsBefore
    const font = ls * 1.05
    const layer = svgEl<SVGGElement>('g', { class: 'scorelegend' })
    lines.forEach((items, li) => {
      let x = x0 + ls * 0.5
      const y = bottom + ls * (rows + 0.35) + font * 1.1 + li * ls * LEGEND_LINE
      for (const it of items) {
        if (it.kind !== 'plain') {
          const color = it.kind === 'slur' ? SLUR_COLOR : it.kind === 'stacc' ? STACCATO_COLOR : it.kind === 'dot' ? DOT_COLOR : dynColor(it.kind)
          const cx = x + ls * 0.4
          layer.appendChild(svgEl(it.kind === 'slur' ? 'rect' : 'circle', { class: 'sw', x: cx - ls * 0.38, y: y - ls * 0.98, width: ls * 0.76, height: ls * 0.5, rx: ls * 0.12, cx, cy: y - ls * 0.34, r: ls * 0.3, fill: color }))
          x += ls * 1.05
        }
        const t = svgEl<SVGTextElement>('text', { x, y, 'font-size': font })
        t.textContent = it.text
        layer.appendChild(t)
        x += it.text.length * font * 0.52 + ls * 1.8
      }
    })
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
    return lines.length
  }

  /**
   * The number of every measure above its first barline:
   * "0" for a pickup, "i" for an intro rest measure. The number of the measure being played
   * lights up (setCurrentMeasure), the numbers of a chosen phrase get a light background.
   */
  private drawNumbers(svg: SVGSVGElement, measures: SVGGElement[], piece: Piece, ls: number): SVGGElement {
    const layer = svgEl<SVGGElement>('g', { class: 'mnumlayer', 'font-size': ls })
    // volta brackets hang above the staff from the barline of their first measure: a number there must fit underneath
    const voltas = [...svg.querySelectorAll('g.voltaBracket')].map((v) => {
      const b = (v as SVGGElement).getBBox()
      return { x: b.x, bottom: b.y + b.height }
    })
    // very narrow measures in a row (empty measures in 3/8, say): a number that would cover the previous one stays hidden
    let prev = { top: NaN, right: -Infinity }
    for (const m of measures) {
      const mi = Number(m.id.slice(1))
      const pm = piece.measures[mi]
      if (!pm) continue
      const d = m.querySelector('g.staff > path')?.getAttribute('d') ?? ''
      const top = Number((/^M\s*[-\d.]+\s+([-\d.]+)/.exec(d)?.[1] ?? NaN))
      if (!Number.isFinite(top)) continue
      const label = pm.intro ? 'i' : pm.number
      const g = svgEl<SVGGElement>('g', { class: 'mn' + (pm.intro ? ' i' : ''), 'data-m': mi })
      const x0 = m.getBBox().x
      const x = x0 + ls * 0.15
      const w = ls * (1.0 * label.length + 0.5)
      // full size, or as high as the space between the volta and the staff allows (a little smaller then)
      const volta = voltas.find((v) => Math.abs(v.x - x0) < ls)
      const boxH = Math.max(ls * 0.9, Math.min(ls * 1.64, volta ? top - volta.bottom - ls * 0.3 : ls * 1.64))
      g.appendChild(svgEl('rect', { class: 'nbg', x: x - ls * 0.2, y: top - ls * 0.06 - boxH, width: w, height: boxH, rx: ls * 0.18 }))
      const t = svgEl<SVGTextElement>('text', { x, y: top - ls * 0.34, 'font-size': ls * 1.4 * (boxH / (ls * 1.64)) })
      t.textContent = label
      g.appendChild(t)
      if (top === prev.top && x - ls * 0.2 < prev.right) g.setAttribute('display', 'none')
      else prev = { top, right: x - ls * 0.2 + w }
      layer.appendChild(g)
      this.numbers.set(mi, g)
    }
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
    this.applyFocus()
    if (this.curMeasure !== null) this.setCurrentMeasure(this.curMeasure)
    return layer
  }

  /**
   * Verloop (SPEC §4.6): where the play order jumps, a numbered badge at the end of the measure it
   * leaves ("1 ↩" back, "1 ↪" forward) and the same number at the start of the measure it lands on
   * ("▸1"). Colours: repeat blue, volta green, D.C./D.S. purple, Coda orange.
   */
  private drawJumps(svg: SVGSVGElement, measures: SVGGElement[], piece: Piece, ls: number): SVGGElement | null {
    const jumps = flowJumps(piece)
    if (!jumps.length) return null
    const layer = svgEl<SVGGElement>('g', { class: 'jumplayer' })
    const byIdx = new Map(measures.map((m) => [Number(m.id.slice(1)), m]))
    const topOf = (m: SVGGElement) => {
      const d = m.querySelector('g.staff > path')?.getAttribute('d') ?? ''
      return Number((/^M\s*[-\d.]+\s+([-\d.]+)/.exec(d)?.[1] ?? NaN))
    }
    const seen = new Set<string>()
    // what is already drawn above the staff: a badge moves up until it is free of all of it (and of the other badges)
    const taken: { x: number; y: number; w: number; h: number }[] = []
    svg.querySelectorAll<SVGGraphicsElement>('g.fing, g.dir, g.repeatMark, g.segno, g.coda, g.tempo, g.fermata, g.voltaBracket, g.note, g.breath, g.mnumlayer rect, g.reh').forEach((e) => {
      try { const b = e.getBBox(); if (b.width && b.height) taken.push({ x: b.x, y: b.y, w: b.width, h: b.height }) } catch { /* not rendered */ }
    })
    const free = (x: number, y: number, w: number, h: number) =>
      !taken.some((b) => x < b.x + b.w + ls * 0.1 && b.x < x + w + ls * 0.1 && y < b.y + b.h + ls * 0.1 && b.y < y + h + ls * 0.1)
    const badge = (x: number, top: number, text: string, kind: string, anchor: 'start' | 'end') => {
      const h = ls * 1.5, w = ls * (0.82 * text.length + 0.7)
      const x0 = anchor === 'end' ? x - w : x
      // the nearest free place: a little higher (at most 3 spaces), or along the measure (away from the barline)
      const base = top - ls * 0.4 - h
      let best = { x: x0, y: base }, found = false
      for (let up = 0; up <= 6 && !found; up++) {
        for (const side of [0, 1, 2, 3, 4, 5, 6]) {
          const dx = side * ls * 0.8 * (anchor === 'end' ? -1 : 1)
          if (free(x0 + dx, base - up * ls * 0.5, w, h)) { best = { x: x0 + dx, y: base - up * ls * 0.5 }; found = true; break }
        }
      }
      // nowhere near: above the rest
      for (let up = 7; !found && up <= 20; up++) if (free(x0, base - up * ls * 0.5, w, h)) { best = { x: x0, y: base - up * ls * 0.5 }; found = true }
      const y = best.y
      const xb = best.x
      taken.push({ x: xb, y, w, h })
      const g = svgEl<SVGGElement>('g', { class: `jb ${kind}` })
      g.appendChild(svgEl('rect', { x: xb, y, width: w, height: h, rx: h / 2 }))
      const t = svgEl<SVGTextElement>('text', { x: xb + w / 2, y: y + h * 0.73, 'font-size': ls * 1.2 })
      t.textContent = text
      g.appendChild(t)
      layer.appendChild(g)
    }
    for (const j of jumps) {
      const key = `${j.fromMeasure}-${j.toMeasure}`
      if (seen.has(key)) continue
      seen.add(key)
      const from = byIdx.get(j.fromMeasure), to = byIdx.get(j.toMeasure)
      const back = j.toMeasure < j.fromMeasure
      if (from) {
        const top = topOf(from)
        // the right end of the staff lines (the box of the measure also holds texts such as "D.S. al Coda")
        const d = from.querySelector('g.staff > path')?.getAttribute('d') ?? ''
        const xs = [...d.matchAll(/[ML]\s*([-\d.]+)/g)].map((x) => Number(x[1]))
        const right = xs.length ? Math.max(...xs) : from.getBBox().x + from.getBBox().width
        if (Number.isFinite(top)) badge(right - ls * 0.4, top, `${j.n} ${back ? '↩' : '↪'}`, j.kind, 'end')
      }
      if (to) {
        const top = topOf(to)
        const pm = piece.measures[j.toMeasure]
        const numW = this.showNumbers ? ls * (1.0 * (pm.intro ? 1 : pm.number.length) + 0.9) : ls * 0.3
        if (Number.isFinite(top)) badge(to.getBBox().x + numW, top, `▸${j.n}`, j.kind, 'start')
      }
    }
    ;(measures[0].closest('g.system')?.parentElement ?? svg).appendChild(layer)
    return layer
  }

  private numbersLayer: SVGGElement | null = null
  private numbers = new Map<number, SVGGElement>()
  private curMeasure: number | null = null

  /** Highlight the number of the measure being played (measure index, null = none). */
  setCurrentMeasure(mi: number | null) {
    this.curMeasure = mi
    for (const [k, g] of this.numbers) g.classList.toggle('cur', k === mi)
  }

  private marker(key: string, x: number, yTop: number, ls: number, label: string, one: boolean, offbeat = false): SVGGElement {
    const g = svgEl<SVGGElement>('g', { class: 'bt' + (one ? ' one' : '') + (offbeat ? ' ob' : '') })
    const top = yTop + (offbeat ? ls * 0.18 : 0)
    const cy = yTop + ls * (offbeat ? 1.2 : 1.32)
    if (label && !offbeat) g.appendChild(svgEl('circle', { class: 'halo', cx: x, cy, r: ls * (one ? 1.06 : 0.96) }))
    if (label) {
      const t = svgEl<SVGTextElement>('text', { x, y: cy + ls * (offbeat ? 0.3 : one ? 0.5 : 0.43), 'font-size': ls * (offbeat ? 0.85 : one ? 1.42 : 1.22) })
      t.textContent = label
      g.appendChild(t)
    }
    // a short stub above the "&", a longer one for a beat
    g.appendChild(svgEl('line', { class: 'tk', x1: x, y1: top, x2: x, y2: yTop + ls * (offbeat ? 0.34 : 0.42) }))
    this.marks.set(key, g)
    return g
  }

  /** Ticks of the slice that is playing now. */
  setTicks(vis: VisTick[]) {
    this.vis = vis
    this.update(this.lastQ)
  }

  private lastQ: number | null = null

  /** Light what sounds at quarter position q (null = not playing). */
  update(q: number | null) {
    this.lastQ = q
    const next = new Set<SVGElement>()
    if (q !== null) {
      let bar: VisTick | null = null
      for (const v of this.vis) {
        if (v.kind !== 'bar' || v.t > q + 1e-3) continue
        if (!bar || v.t >= bar.t) bar = v
      }
      if (bar && bar.m >= 0) {
        const b = this.marks.get(`b${bar.m}:${bar.j}`)
        if (b) next.add(b)
        // the "&" marker takes over halfway through the beat
        const unit = 4 / this.piece.measures[bar.m].beatType
        const o = this.marks.get(`o${bar.m}:${bar.j}`)
        if (o && q >= bar.t + unit / 2 - 1e-3) next.add(o)
      }
      for (const v of this.vis) {
        if (v.kind !== 'rhythm' || !v.id) continue
        if (v.t <= q && q < v.t + 0.3) {
          const r = this.rings.get(v.id)
          if (r) next.add(r)
        }
      }
    }
    for (const e of this.lit) if (!next.has(e)) e.classList.remove('cur')
    for (const e of next) if (!this.lit.has(e)) e.classList.add('cur')
    this.lit = next
  }

  setFocus(measures: Set<number> | null) {
    this.focus = measures
    this.applyFocus()
  }

  private applyFocus() {
    // per marker, not per group: a count-in tick outside the phrase still lights up at full strength
    for (const [mi, g] of this.byMeasure) {
      const dim = !!this.focus && !this.focus.has(mi)
      for (const c of g.children) c.classList.toggle('dim', dim)
    }
    for (const r of this.rings.values()) {
      const n = this.piece.notes.find((x) => x.id === r.dataset.id)
      r.classList.toggle('dim', !!this.focus && (!!n && !this.focus.has(n.measure)))
    }
    // the big dynamics marks and the rings around dots are separate layers: they turn grey per measure too
    this.svg?.querySelectorAll<SVGElement>('g.dynlayer [data-m], g.dotlayer [data-m]').forEach((e) => {
      e.classList.toggle('dim', !!this.focus && !this.focus.has(Number(e.dataset.m)))
    })
    // the numbers of the measures of a chosen phrase get a light background
    for (const [mi, g] of this.numbers) g.classList.toggle('insel', !!this.focus && this.focus.has(mi))
  }
}

/** Band behind the notes of a measure from x0 to x1: the colour of the mark, more opaque when louder. */
function band(m: SVGGElement, x0: number, x1: number, g: Geo, color: string, level: number) {
  const notes = m.querySelector('g.layer')
  if (!notes) return
  notes.insertBefore(
    svgEl('rect', { class: 'dynband', x: x0, width: x1 - x0, y: g.top, height: g.staffH, fill: color, 'fill-opacity': (0.10 + 0.2 * level).toFixed(3) }),
    notes.firstChild,
  )
}

/** Horizontal place of quarter position t inside the measure: on a note or rest, else evenly between the neighbours. */
function xAt(g: Geo, t: number, ls: number): number {
  const a = g.anchors
  const endPad = ls * 0.8
  const start = a.length ? a[0] : { pos: 0, x: g.x0 + ls * 0.6 }
  const end = a.length ? { pos: g.len, x: g.x1 - endPad } : { pos: g.len, x: g.x1 - endPad }
  let lo = start, hi = end
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i].pos - t) < 1e-6) return a[i].x
    if (a[i].pos < t) lo = a[i]
    else { hi = a[i]; break }
  }
  const f = (t - lo.pos) / (hi.pos - lo.pos || 1)
  return lo.x + f * (hi.x - lo.x)
}

function lineSpacing(svg: SVGSVGElement): number {
  const ys = [...svg.querySelectorAll<SVGPathElement>('g.measure path')].slice(0, 5).map((p) => {
    const m = /M\s*[-\d.]+\s+([-\d.]+)/.exec(p.getAttribute('d') || '')
    return m ? Number(m[1]) : NaN
  })
  const d = ys[1] - ys[0]
  return Number.isFinite(d) && d > 0 ? d : 180
}

/** The count-in of the book in the header ("Tel 1 2 3 4 | 1 2"): every tick with a countIndex, a gap at each new bar. */
export class CountView {
  private boxes: HTMLSpanElement[] = []
  private on = -1
  constructor(private el: HTMLElement) {}
  /** Returns true when the display is visible. */
  update(vis: VisTick[], q: number | null): boolean {
    const ticks = vis.filter((v) => v.countIndex !== undefined).sort((a, b) => a.countIndex! - b.countIndex!)
    const last = ticks[ticks.length - 1]
    const active = q !== null && !!last && q < last.t + (last.beatUnit ?? 1) - 1e-3
    this.el.hidden = !active
    if (!active) return false
    if (this.boxes.length !== ticks.length) {
      this.el.innerHTML = 'Tel '
      this.boxes = ticks.map((v) => {
        const s = document.createElement('span')
        s.className = 'c' + (v.accent && v.countIndex! > 0 ? ' bar' : '')
        s.textContent = v.label ?? String(v.j + 1)
        this.el.appendChild(s)
        return s
      })
    }
    let cur = -1
    ticks.forEach((v, i) => {
      if (v.t <= q! + 1e-3) cur = i
    })
    if (cur !== this.on) {
      this.on = cur
      this.boxes.forEach((b, i) => b.classList.toggle('on', i === cur))
    }
    return true
  }
}

/**
 * Give every rest in the MusicXML an id and find its position, walking the notes in order
 * (notes have a known position, rests fill the gaps). Verovio keeps the id in the score SVG,
 * so the cursor can light rests up like notes.
 */
export function readRests(doc: XMLDocument, piece: Piece): Rest[] {
  const out: Rest[] = []
  const f = (n: number, d: number) => {
    const g = gcd(n, d)
    n /= g; d /= g
    return d === 1 ? String(n) : `${n}/${d}`
  }
  const notesById = new Map(piece.notes.map((n) => [n.id, n]))
  let divisions = 1
  let mi = -1
  // the voice David plays only (a duet has a second part: the rests of the other voice get no id);
  // the measures get their id in the first part (the SVG measure gets it too, so the layer can find
  // it back; multi-rests keep the first one)
  const parts = [...doc.querySelectorAll('part')]
  parts[0]?.querySelectorAll(':scope > measure').forEach((m, i) => m.setAttribute('id', `m${i}`))
  ;(parts[piece.voicePart ?? 0] ?? parts[0])?.querySelectorAll(':scope > measure').forEach((m) => {
    mi++
    const d = m.querySelector('attributes > divisions')
    if (d) divisions = Number(d.textContent) || 1
    const full = piece.measures[mi] ? frac(piece.measures[mi].length) : 0
    let cursor = 0 // position inside the measure, in MusicXML duration units
    m.querySelectorAll(':scope > note').forEach((n, i) => {
      const units = Number(n.querySelector('duration')?.textContent ?? 0)
      if (n.querySelector('rest')) {
        const id = `r${mi}n${i}`
        n.setAttribute('id', id)
        out.push({ id, measure: mi, pos: f(cursor, divisions), dur: f(units, divisions) })
        cursor = n.querySelector('rest')?.getAttribute('measure') === 'yes' ? Math.round(full * divisions) : cursor + units
      } else {
        const known = notesById.get(n.getAttribute('id')!)
        cursor = known ? Math.round((frac(known.pos) + frac(known.dur)) * divisions) : cursor + units
      }
    })
  })
  return out
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
