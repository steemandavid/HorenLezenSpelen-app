/**
 * Solo editor (SPEC §4.16): measures the book leaves empty for a solo of your own ("fill" measures,
 * a multi-measure rest with the text "solo") get notes written by David. The book's own notes are
 * never changed. A solo is stored per piece (key `hls:solo:<piece>`, synced, newest wins).
 *
 * Everything here is pure: the data model, the edits, the tone sets and the example solo, plus
 * applySolo, which writes the solo into a copy of the piece (notes for player and layers) and into
 * the MusicXML (for Verovio).
 */
import { frac, type Note, type Piece } from './types'

/** One note of a solo. Position and length in sixteenths from the start of the measure; written pitch. */
export interface SoloNote {
  p: number
  d: number
  s: string // step C..B
  a: number // -1 flat, 0, 1 sharp
  o: number // octave
  t?: boolean // tied to the next note (same pitch, right after it)
}
/** measure index (as string, JSON keys) -> notes sorted by position */
export type Solo = Record<string, SoloNote[]>

export interface Tone { s: string; a: number; o: number; midi: number }
export type ToneSet = 'boek' | 'geleerd' | 'toonladder'

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
/** The lengths that can be written as one note, in sixteenths (with dots). */
export const VALUES = [16, 12, 8, 6, 4, 3, 2, 1]
/** The lengths repeated tapping cycles through: whole, half, quarter, eighth, sixteenth. */
export const CYCLE = [16, 8, 4, 2, 1]
const TYPE: Record<number, [string, boolean]> = {
  16: ['whole', false], 12: ['half', true], 8: ['half', false], 6: ['quarter', true],
  4: ['quarter', false], 3: ['eighth', true], 2: ['eighth', false], 1: ['16th', false],
}

export const midiOf = (n: { s: string; a: number; o: number }) => 12 * (n.o + 1) + SEMI[n.s] + n.a
/** Diatonic index (C4 = 28): the place on the staff. */
export const diaOf = (n: { s: string; o: number }) => n.o * 7 + STEPS.indexOf(n.s)
export const fromDia = (i: number) => ({ s: STEPS[((i % 7) + 7) % 7], o: Math.floor(i / 7) })

export function parseTone(t: string): Tone | null {
  const m = /^([A-G])(#|b)?(\d)$/.exec(t.trim())
  if (!m) return null
  const x = { s: m[1], a: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, o: Number(m[3]) }
  return { ...x, midi: midiOf(x) }
}
export const toneName = (t: { s: string; a: number; o: number }) => `${t.s}${t.a > 0 ? '#' : t.a < 0 ? 'b' : ''}${t.o}`

/** The alteration the key signature gives a step (fifths < 0: flats). */
export function keyAlter(fifths: number, step: string): number {
  const sharps = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
  const flats = ['B', 'E', 'A', 'D', 'G', 'C', 'F']
  if (fifths > 0) return sharps.slice(0, fifths).includes(step) ? 1 : 0
  if (fifths < 0) return flats.slice(0, -fifths).includes(step) ? -1 : 0
  return 0
}

export const fillMeasures = (piece: Piece): number[] => piece.measures.filter((m) => m.fill).map((m) => m.idx)
export const hasFill = (piece: Piece) => piece.measures.some((m) => m.fill)
export const measureLen = (piece: Piece, mi: number) => Math.round(frac(piece.measures[mi].length) * 4)
export const isEmpty = (solo: Solo) => !Object.values(solo).some((ns) => ns.length)

/** The longest writable length that fits in `room` sixteenths (0 if nothing fits). */
export const fitLen = (room: number) => VALUES.find((v) => v <= room) ?? 0

/** Free sixteenths from position p to the next note (other than note `skip`) or the end of the measure. */
export function room(notes: SoloNote[], p: number, len: number, skip?: SoloNote): number {
  let end = len
  for (const n of notes) if (n !== skip && n.p >= p && n.p < end) end = n.p
  return end - p
}

// ---------- tone sets ----------

/** Tones of the key from lo to hi (written midi), spelled with the key signature. */
export function scaleTones(fifths: number, lo: number, hi: number): Tone[] {
  const out: Tone[] = []
  for (let i = 21; i <= 45; i++) {
    const { s, o } = fromDia(i)
    const t = { s, a: keyAlter(fifths, s), o }
    const midi = midiOf(t)
    if (midi >= lo && midi <= hi) out.push({ ...t, midi })
  }
  return out
}

/** The tone set for the editor, sorted from low to high, without duplicates. */
export function toneSet(which: ToneSet, piece: Piece, learned: Tone[]): Tone[] {
  let tones: Tone[]
  const lo = learned.length ? Math.min(...learned.map((t) => t.midi)) : 60
  const hi = learned.length ? Math.max(...learned.map((t) => t.midi)) : 74
  if (which === 'boek' && piece.tones?.length) tones = piece.tones.map(parseTone).filter((t): t is Tone => !!t)
  else if (which === 'geleerd' && learned.length) tones = learned
  else tones = scaleTones(piece.key, lo, hi)
  const seen = new Set<number>()
  return [...tones].sort((a, b) => a.midi - b.midi).filter((t) => (seen.has(t.midi) ? false : (seen.add(t.midi), true)))
}

/** Every pitch David has played so far: the notes of the pieces up to this lesson, and the lessons' new notes. */
export function learnedTones(pieces: Piece[], newNotes: string[]): Tone[] {
  const out = new Map<number, Tone>()
  for (const p of pieces) for (const n of p.notes) {
    const t = { s: n.step, a: n.alter, o: n.octave, midi: n.midi }
    if (!out.has(t.midi)) out.set(t.midi, t)
  }
  for (const s of newNotes) {
    const t = parseTone(s)
    if (t && !out.has(t.midi)) out.set(t.midi, t)
  }
  return [...out.values()].sort((a, b) => a.midi - b.midi)
}

/**
 * The tone for a tap on staff position `dia`: a tone of the set on that line or space (the one the
 * key signature gives if there are two), otherwise the nearest tone of the set.
 */
export function toneAt(tones: Tone[], dia: number, fifths: number): Tone | null {
  if (!tones.length) return null
  const here = tones.filter((t) => diaOf(t) === dia)
  if (here.length) {
    const { s } = fromDia(dia)
    return here.find((t) => t.a === keyAlter(fifths, s)) ?? here.find((t) => t.a === 0) ?? here[0]
  }
  const { s, o } = fromDia(dia)
  const midi = midiOf({ s, a: keyAlter(fifths, s), o })
  return [...tones].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi) || a.midi - b.midi)[0]
}

// ---------- edits (all return a new solo) ----------

const clone = (solo: Solo): Solo => JSON.parse(JSON.stringify(solo))
const sorted = (ns: SoloNote[]) => ns.sort((a, b) => a.p - b.p)

/** The note sounding at position p of measure mi, if any. */
export const noteAt = (solo: Solo, mi: number, p: number) => (solo[mi] ?? []).find((n) => p >= n.p && p < n.p + n.d) ?? null

/** Put a note at position p (a free place); its length is limited to the free room. */
export function insertNote(solo: Solo, mi: number, len: number, p: number, d: number, tone: Tone): { solo: Solo; note: SoloNote | null } {
  const out = clone(solo)
  const ns = out[mi] ?? (out[mi] = [])
  if (noteAt(out, mi, p)) return { solo, note: null }
  const dd = fitLen(Math.min(d, room(ns, p, len)))
  if (!dd) return { solo, note: null }
  const note: SoloNote = { p, d: dd, s: tone.s, a: tone.a, o: tone.o }
  ns.push(note)
  sorted(ns)
  return { solo: out, note }
}

const find = (out: Solo, mi: number, p: number) => (out[mi] ?? []).find((n) => n.p === p) ?? null

/** Next length when tapping a note again: whole, half, quarter, eighth, sixteenth, around; never longer than fits. */
export function cycleLength(solo: Solo, mi: number, len: number, p: number): Solo {
  const out = clone(solo)
  const n = find(out, mi, p)
  if (!n) return solo
  const free = room(out[mi], n.p, len, n)
  const options = [...new Set(CYCLE.map((v) => fitLen(Math.min(v, free))).filter(Boolean))].sort((a, b) => b - a)
  const smaller = options.find((v) => v < n.d)
  n.d = smaller ?? options[0]
  return out
}

export function setTone(solo: Solo, mi: number, p: number, tone: Tone): Solo {
  const out = clone(solo)
  const n = find(out, mi, p)
  if (!n) return solo
  Object.assign(n, { s: tone.s, a: tone.a, o: tone.o })
  return out
}

/** One tone higher or lower in the set. */
export function stepTone(solo: Solo, mi: number, p: number, tones: Tone[], dir: 1 | -1): Solo {
  const n = find(solo, mi, p)
  if (!n || !tones.length) return solo
  const m = midiOf(n)
  const next = dir > 0 ? tones.find((t) => t.midi > m) : [...tones].reverse().find((t) => t.midi < m)
  return next ? setTone(solo, mi, p, next) : solo
}

/** A dot: half as long again if that fits; a dotted note loses its dot. */
export function toggleDot(solo: Solo, mi: number, len: number, p: number): Solo {
  const out = clone(solo)
  const n = find(out, mi, p)
  if (!n) return solo
  if (n.d === 12 || n.d === 6 || n.d === 3) n.d = (n.d / 3) * 2
  else if (n.d >= 2 && n.d * 1.5 <= room(out[mi], n.p, len, n) && n.d * 1.5 < 16) n.d = n.d * 1.5
  else return solo
  return out
}

/** Tie to the next note: only when that note follows right after it (also in the next measure). */
export function toggleTie(solo: Solo, mi: number, p: number): Solo {
  const out = clone(solo)
  const n = find(out, mi, p)
  if (!n) return solo
  if (n.t) delete n.t
  else n.t = true
  return out
}

export function removeNote(solo: Solo, mi: number, p: number): Solo {
  const out = clone(solo)
  out[mi] = (out[mi] ?? []).filter((n) => n.p !== p)
  return out
}

/** Copy the notes of one measure over another one (of the same length). */
export function copyMeasure(solo: Solo, from: number, to: number): Solo {
  const out = clone(solo)
  out[to] = JSON.parse(JSON.stringify(out[from] ?? []))
  return out
}

// ---------- the solo in the piece ----------

/** The note following n (same measure or the first note of the next fill measure), if it starts right after it. */
function nextAdjacent(solo: Solo, piece: Piece, mi: number, n: SoloNote): SoloNote | null {
  const ns = solo[mi] ?? []
  const len = measureLen(piece, mi)
  if (n.p + n.d < len) return ns.find((x) => x.p === n.p + n.d) ?? null
  const nx = piece.measures[mi + 1]
  if (!nx?.fill) return null
  return (solo[mi + 1] ?? []).find((x) => x.p === 0) ?? null
}
/** Whether a tie of n is valid: the next note follows right after it, at the same pitch. */
export function tieOk(solo: Solo, piece: Piece, mi: number, n: SoloNote): boolean {
  const nx = nextAdjacent(solo, piece, mi, n)
  return !!n.t && !!nx && midiOf(nx) === midiOf(n)
}

export const soloId = (mi: number, i: number) => `s${mi}n${i}`

/**
 * The piece with the solo written in: a copy of the piece whose notes include the solo, and the
 * MusicXML with notes, rests, accidentals, beams and ties in the fill measures. The multi-measure
 * rest of the fill measures is always spread out, so every measure can be tapped.
 */
export function applySolo(piece: Piece, xml: string, solo: Solo): { piece: Piece; xml: string } {
  const fill = new Set(fillMeasures(piece))
  if (!fill.size) return { piece, xml }
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const extra: Note[] = []
  let divisions = 12
  let tiedIn = new Set<number>() // positions (always 0) in this measure that a tie from the previous measure ends on
  doc.querySelectorAll('part > measure').forEach((m, mi) => {
    const d = m.querySelector('attributes > divisions')
    if (d) divisions = Number(d.textContent) || divisions
    if (!fill.has(mi)) { tiedIn = new Set(); return }
    m.querySelectorAll('measure-style').forEach((ms) => {
      const a = ms.parentElement!
      ms.remove()
      if (!a.children.length) a.remove()
    })
    const len = measureLen(piece, mi)
    const notes = [...(solo[mi] ?? [])].sort((a, b) => a.p - b.p).filter((n) => n.p + n.d <= len)
    const old = [...m.querySelectorAll(':scope > note')]
    const anchor = old[0] ?? null
    const el = (tag: string, text?: string, attrs: Record<string, string> = {}) => {
      const e = doc.createElement(tag)
      if (text !== undefined) e.textContent = text
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
      return e
    }
    const put = (e: Element) => (anchor ? m.insertBefore(e, anchor) : m.appendChild(e))
    const units = (x: number) => String(Math.round((x * divisions) / 4))
    if (!notes.length) {
      const r = el('note'); r.append(el('rest', undefined, { measure: 'yes' }), el('duration', units(len)), el('voice', '1'))
      put(r)
    } else {
      // accidentals: what the key signature and earlier notes of this measure already say
      const state = new Map<string, number>()
      const beatLen = piece.measures[mi].beatType === 8 && piece.measures[mi].beats % 3 === 0 ? 6 : (16 / piece.measures[mi].beatType)
      // beams: notes shorter than a beat, one after the other within the same beat
      const beams = new Map<SoloNote, string[]>()
      const groups: SoloNote[][] = []
      let g: SoloNote[] = []
      for (const n of notes) {
        const prev = g[g.length - 1]
        const fits = n.d < beatLen && (!prev || (prev.p + prev.d === n.p && Math.floor(prev.p / beatLen) === Math.floor(n.p / beatLen)))
        if (fits) g.push(n)
        else { groups.push(g); g = n.d < beatLen ? [n] : [] }
      }
      groups.push(g)
      for (const gr of groups.filter((x) => x.length > 1)) {
        gr.forEach((n, j) => beams.set(n, [j === 0 ? 'begin' : j === gr.length - 1 ? 'end' : 'continue']))
        // second beam for sixteenths
        for (let j = 0; j < gr.length; j++) {
          if (gr[j].d !== 1) continue
          const prev16 = j > 0 && gr[j - 1].d === 1, next16 = j < gr.length - 1 && gr[j + 1].d === 1
          beams.get(gr[j])!.push(prev16 && next16 ? 'continue' : next16 ? 'begin' : prev16 ? 'end' : j === 0 ? 'forward hook' : 'backward hook')
        }
      }
      let pos = 0
      const rest = (from: number, to: number) => {
        let p = from
        while (p < to) {
          const v = [16, 8, 4, 2, 1].find((x) => x <= to - p && p % x === 0) ?? 1
          const r = el('note'); r.append(el('rest'), el('duration', units(v)), el('voice', '1'), el('type', TYPE[v][0]))
          put(r)
          p += v
        }
      }
      notes.forEach((n, i) => {
        if (n.p > pos) rest(pos, n.p)
        const id = soloId(mi, i)
        const tieStart = tieOk(solo, piece, mi, n)
        const tieStop = tiedIn.has(n.p) || notes.some((x) => x.p + x.d === n.p && tieOk(solo, piece, mi, x))
        const key = `${n.s}${n.o}`
        const acc = state.has(key) ? state.get(key)! : keyAlter(piece.key, n.s)
        const accidental = acc !== n.a ? (n.a < 0 ? 'flat' : n.a > 0 ? 'sharp' : 'natural') : null
        state.set(key, n.a)
        const e = el('note', undefined, { id })
        const pitch = el('pitch'); pitch.append(el('step', n.s))
        if (n.a) pitch.append(el('alter', String(n.a)))
        pitch.append(el('octave', String(n.o)))
        e.append(pitch, el('duration', units(n.d)))
        if (tieStop) e.append(el('tie', undefined, { type: 'stop' }))
        if (tieStart) e.append(el('tie', undefined, { type: 'start' }))
        e.append(el('voice', '1'), el('type', TYPE[n.d][0]))
        if (TYPE[n.d][1]) e.append(el('dot'))
        if (accidental) e.append(el('accidental', accidental))
        ;(beams.get(n) ?? []).forEach((b, k) => e.append(el('beam', b, { number: String(k + 1) })))
        if (tieStart || tieStop) {
          const nots = el('notations')
          if (tieStop) nots.append(el('tied', undefined, { type: 'stop' }))
          if (tieStart) nots.append(el('tied', undefined, { type: 'start' }))
          e.append(nots)
        }
        put(e)
        extra.push({
          id, measure: mi, pos: `${n.p}/4`, dur: `${n.d}/4`, step: n.s, alter: n.a, octave: n.o, midi: midiOf(n),
          accidental, staccato: false, accent: false, tenuto: false, breath: false, tieStart, tieStop,
          slurStart: false, slurStop: false, fermata: false,
        })
        pos = n.p + n.d
      })
      if (pos < len) rest(pos, len)
    }
    old.forEach((o) => o.remove())
    // a tie over the bar line ends on the first note of the next measure
    const last = notes[notes.length - 1]
    tiedIn = last && last.p + last.d === len && tieOk(solo, piece, mi, last) ? new Set([0]) : new Set()
  })
  const notes = [...piece.notes.filter((n) => !fill.has(n.measure)), ...extra]
    .sort((a, b) => a.measure - b.measure || frac(a.pos) - frac(b.pos))
  return { piece: { ...piece, notes }, xml: new XMLSerializer().serializeToString(doc) }
}

// ---------- example solo ----------

/** A note of the melody while varying it: q = place in the tone set (fractional: between two tones). */
interface Cell { p: number; d: number; q: number; t?: boolean }

/**
 * Place of a pitch in the tone set, as a number: 3 = the fourth tone, 3.5 = halfway to the fifth.
 * Outside the set it goes on at the average step size, so the shape of a melody survives.
 */
export function placeOf(tones: Tone[], midi: number): number {
  const n = tones.length
  if (n < 2) return 0
  const avg = (tones[n - 1].midi - tones[0].midi) / (n - 1) || 2
  if (midi <= tones[0].midi) return (midi - tones[0].midi) / avg
  if (midi >= tones[n - 1].midi) return n - 1 + (midi - tones[n - 1].midi) / avg
  const k = tones.findIndex((t) => t.midi >= midi)
  const a = tones[k - 1], b = tones[k]
  return k - 1 + (midi - a.midi) / (b.midi - a.midi)
}
/** Back to a tone of the set; beyond an end the melody turns around instead of sticking to one tone. */
const toIndex = (q: number, n: number) => {
  let i = Math.round(q)
  if (n < 2) return 0
  while (i < 0 || i > n - 1) i = i < 0 ? -i : 2 * (n - 1) - i
  return i
}

/**
 * The melody of the piece as material: its measures in playing order (each once), only full
 * measures that are mostly notes (no intro, opmaat or a measure that is mostly rests).
 */
function themeOf(piece: Piece, tones: Tone[]): Cell[][] {
  const seen = new Set<number>()
  const out: Cell[][] = []
  for (const mi of piece.playOrder) {
    const m = piece.measures[mi]
    if (seen.has(mi) || m.fill || m.intro || m.pickup) continue
    seen.add(mi)
    const cells = piece.notes.filter((n) => n.measure === mi)
      .map((n) => ({ p: frac(n.pos) * 4, d: frac(n.dur) * 4, q: placeOf(tones, n.midi), t: n.tieStart || undefined }))
    if (!cells.length || !cells.every((c) => Number.isInteger(c.p) && VALUES.includes(c.d))) continue
    if (cells.reduce((a, c) => a + c.d, 0) * 2 < measureLen(piece, mi)) continue
    out.push(cells)
  }
  return out
}

type Kind = 'thema' | 'sequens' | 'ontwikkeling' | 'slot'

/**
 * An example solo that builds on the melody of the piece (wish of David, 2026-12-15): the solo
 * measures are cut into phrases of four, and every phrase takes four measures of the piece's own
 * melody and varies them, as a soloist would:
 * - the first phrase quotes the theme, with a few ornaments (thema);
 * - the middle phrases repeat it a tone higher or lower (sequens), or develop it: the melody turned
 *   upside down, the rhythm of another measure, notes split into passing tones or merged (ontwikkeling);
 * - the last phrase comes back to the theme and closes (slot).
 * Each phrase ends on a held note: halfway on the fifth of the closing tone, at the end on the tone
 * the piece itself ends with. Every tone is from the chosen set; where the melody goes beyond the
 * set, the phrase is moved up or down so that its shape stays.
 */
export function exampleSolo(piece: Piece, tones: Tone[], rnd: () => number = Math.random): Solo {
  const fill = fillMeasures(piece)
  if (!fill.length || !tones.length) return {}
  const n = tones.length
  let theme = themeOf(piece, tones)
  if (!theme.length) theme = [[{ p: 0, d: 4, q: 0 }, { p: 4, d: 4, q: 1 }, { p: 8, d: 8, q: 2 }]]
  const chunks: Cell[][][] = []
  for (let k = 0; k < theme.length; k += 4) chunks.push(theme.slice(k, k + 4))
  const chance = (x: number) => rnd() < x
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]

  // the closing tone: the last note the piece plays; the fifth above it for the half closes
  const lastMi = [...piece.playOrder].reverse().find((mi) => piece.notes.some((x) => x.measure === mi))
  const lastNote = piece.notes.filter((x) => x.measure === lastMi).sort((a, b) => frac(b.pos) - frac(a.pos))[0]
  const finalPc = lastNote ? lastNote.midi % 12 : tones[0].midi % 12
  const nearestWith = (pc: number, q: number) => {
    const ks = tones.map((t, k) => k).filter((k) => tones[k].midi % 12 === pc)
    return ks.length ? ks.reduce((b, k) => (Math.abs(k - q) < Math.abs(b - q) ? k : b)) : null
  }

  // phrases of four measures; a last phrase of one measure joins the one before
  const phrases: number[][] = []
  for (let k = 0; k < fill.length; k += 4) phrases.push(fill.slice(k, k + 4))
  if (phrases.length > 1 && phrases[phrases.length - 1].length === 1) phrases[phrases.length - 2].push(...phrases.pop()!)

  const out: Solo = {}
  let prevShift = 0
  phrases.forEach((ph, j) => {
    const kind: Kind = j === 0 ? 'thema' : j === phrases.length - 1 ? 'slot' : pick(['sequens', 'ontwikkeling'] as Kind[])
    const src = chunks[j % chunks.length]
    const want = kind === 'sequens' ? pick([-2, -1, 1, 2]) : kind === 'ontwikkeling' ? pick([-1, 0, 1]) : 0
    ph.forEach((mi, k) => {
      const len = measureLen(piece, mi)
      // the last phrase ends with the end of the theme; the others take the chunk in order
      const from = kind === 'slot' ? src[(src.length - ph.length + k + src.length * 4) % src.length] : src[k % src.length]
      let cells = from.filter((c) => c.p + c.d <= len).map((c) => ({ ...c }))
      if (kind === 'ontwikkeling') {
        if (chance(0.4)) { const q0 = cells[0].q; cells.forEach((c) => (c.q = q0 - (c.q - q0))) } // upside down
        if (chance(0.3)) {
          // the rhythm of another measure of the piece, the tones of this one
          const other = pick(theme).filter((c) => c.p + c.d <= len)
          const qs = cells.map((c) => c.q)
          cells = other.map((c, x) => ({ p: c.p, d: c.d, q: qs[Math.min(qs.length - 1, Math.floor((x * qs.length) / other.length))] }))
        }
      }
      // ornaments: a long note split into the note and a passing tone, two short notes merged
      const split = kind === 'thema' || kind === 'slot' ? 0.2 : 0.35
      const merge = kind === 'ontwikkeling' ? 0.3 : 0.15
      const res: Cell[] = []
      cells.forEach((c, x) => {
        const next = cells[x + 1]
        const half = c.d === 16 ? 8 : c.d === 8 ? 4 : c.d === 4 ? 2 : c.d === 6 ? 4 : 0
        if (half && !c.t && chance(split)) {
          const dir = next ? Math.sign(next.q - c.q) || pick([-1, 1]) : pick([-1, 1])
          res.push({ p: c.p, d: half, q: c.q }, { p: c.p + half, d: c.d - half, q: c.q + dir })
        } else res.push({ ...c })
      })
      for (let x = 0; x + 1 < res.length; x++) {
        const a = res[x], b = res[x + 1]
        if (a.d === 2 && b.d === 2 && a.p % 4 === 0 && b.p === a.p + 2 && !a.t && chance(merge)) { a.d = 4; res.splice(x + 1, 1) }
      }
      cells = res
      // up or down so that the measure stays in the set (little jumping between measures)
      let best = want, cost = Infinity
      for (let s = -6; s <= 6; s++) {
        const outside = cells.filter((c) => c.q + s < -0.4 || c.q + s > n - 0.6).length
        const cst = outside * 10 + Math.abs(s - want) * 2 + Math.abs(s - prevShift)
        if (cst < cost) { cost = cst; best = s }
      }
      prevShift = best
      cells.forEach((c) => (c.q += best))
      // the end of a phrase: the last note held to the end of the measure, on the fifth or the closing tone
      const lastOfPhrase = k === ph.length - 1
      const lastOfSolo = lastOfPhrase && j === phrases.length - 1
      if (lastOfSolo) {
        const head = cells.filter((c) => c.p + c.d <= len / 2)
        const q = nearestWith(finalPc, head.length ? head[head.length - 1].q : n / 2)
        cells = fitLen(len / 2) === len / 2 ? [...head, { p: len / 2, d: len / 2, q: q ?? 0 }] : head
      } else if (lastOfPhrase) {
        // a measure that already ends on a long note keeps it; otherwise the first half, then held
        const c = cells[cells.length - 1]
        const pc = j % 2 === 0 ? (finalPc + 7) % 12 : finalPc
        if (c && c.d >= 4 && c.p + c.d === len) {
          c.q = nearestWith(pc, c.q) ?? c.q
        } else if (fitLen(len / 2) === len / 2) {
          const head = cells.filter((x) => x.p + x.d <= len / 2)
          const q = nearestWith(pc, head.length ? head[head.length - 1].q : c?.q ?? n / 2)
          cells = [...head, { p: len / 2, d: len / 2, q: q ?? 0 }]
        }
      }
      const ns: SoloNote[] = cells.map((c) => {
        const t = tones[toIndex(c.q, n)]
        return { p: c.p, d: c.d, s: t.s, a: t.a, o: t.o, ...(c.t ? { t: true } : {}) }
      })
      // a tie only where the next note follows right away at the same pitch
      ns.forEach((x, k2) => { const y = ns[k2 + 1]; if (x.t && !(y && y.p === x.p + x.d && midiOf(y) === midiOf(x))) delete x.t })
      out[mi] = ns
    })
  })
  return out
}
