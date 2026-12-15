import { dynLevel } from './music'
import { frac, type Piece } from './types'

/** All times in quarters from the start of the slice. */
export interface NoteEvent {
  k: number // playOrder index
  id: string
  t: number
  dur: number // sounding duration incl. tied continuations
  midi: number // written
  level: number // 0..1 from dynamics
  staccato: boolean
  accent: boolean
  slurToNext: boolean
  attack: boolean // false for a tied continuation (no new attack, no rhythm tick)
}
/** Metronome tick. Bar ticks: measure index k and beat j (counted from the start of a full measure, so a pickup starts at its real beat). */
export interface TickEvent { t: number; accent: boolean; intro?: boolean; k?: number; j?: number; id?: string }
export interface RestEvent { k: number; id: string; t: number; dur: number }
export interface MeasureSpan { k: number; t: number; len: number; beats: number; beatUnit: number; offsetBeats: number }

export interface Timeline {
  notes: NoteEvent[]
  barTicks: TickEvent[]
  rhythmTicks: TickEvent[]
  rests: RestEvent[]
  measures: MeasureSpan[]
  total: number
}

/** Dynamic level in effect at each playOrder index (start of measure), walking the whole order. */
function dynamicsAlongOrder(piece: Piece): { atStart: number[]; marks: Map<string, number> } {
  let level = 0.65
  const atStart: number[] = []
  const marks = new Map<string, number>() // `${k}:${pos}` -> level
  piece.playOrder.forEach((mi, k) => {
    atStart.push(level)
    for (const d of piece.measures[mi].dynamics) {
      level = dynLevel(d.mark)
      marks.set(`${k}:${frac(d.pos)}`, level)
    }
  })
  return { atStart, marks }
}

export function buildTimeline(piece: Piece, a: number, b: number): Timeline {
  const { atStart, marks } = dynamicsAlongOrder(piece)
  const notes: NoteEvent[] = []
  const barTicks: TickEvent[] = []
  const rhythmTicks: TickEvent[] = []
  const rests: RestEvent[] = []
  const measures: MeasureSpan[] = []
  let T = 0
  for (let k = a; k <= b; k++) {
    const m = piece.measures[piece.playOrder[k]]
    const len = frac(m.length)
    const beatUnit = 4 / m.beatType
    const beats = Math.round(len / beatUnit)
    const offsetBeats = m.pickup ? m.beats - beats : 0 // anacrusis: the missing beats are at the start
    measures.push({ k, t: T, len, beats, beatUnit, offsetBeats })
    for (let j = 0; j < beats; j++) barTicks.push({ t: T + j * beatUnit, accent: j + offsetBeats === 0, intro: m.intro, k, j: j + offsetBeats })
    for (const r of piece.rests ?? []) if (r.measure === m.idx) rests.push({ k, id: r.id, t: T + frac(r.pos), dur: frac(r.dur) })
    let level = atStart[k]
    const mNotes = piece.notes.filter((n) => n.measure === m.idx)
    for (const n of mNotes) {
      const pos = frac(n.pos)
      for (const [key, lv] of marks) {
        const [kk, p] = key.split(':').map(Number)
        if (kk === k && p <= pos) level = lv
      }
      const ev: NoteEvent = {
        k, id: n.id, t: T + pos, dur: frac(n.dur), midi: n.midi, level,
        staccato: n.staccato, accent: n.accent, slurToNext: false, attack: !n.tieStop,
      }
      if (n.tieStop) {
        // extend the sounding duration of the note this one is tied from
        const prev = [...notes].reverse().find((e) => e.attack)
        if (prev) prev.dur += ev.dur
      } else {
        rhythmTicks.push({ t: ev.t, accent: false, id: ev.id })
      }
      notes.push(ev)
    }
    T += len
  }
  // legato: inside a slur, notes connect to the next one
  let inSlur = false
  const byId = new Map(piece.notes.map((n) => [n.id, n]))
  for (let i = 0; i < notes.length; i++) {
    const n = byId.get(notes[i].id)!
    if (n.slurStart) inSlur = true
    notes[i].slurToNext = inSlur && !n.slurStop
    if (n.slurStop) inSlur = false
  }
  return { notes, barTicks, rhythmTicks, rests, measures, total: T }
}

/**
 * Whether the D.S. or D.C. at the end of the previous measure is taken here: the jump goes to the
 * segno (D.S.) or to the start (D.C.). The same measure first ending a repeat does not jump yet.
 */
export function jumpTaken(piece: Piece, k: number): boolean {
  const prev = piece.measures[piece.playOrder[k - 1]]
  const mi = piece.playOrder[k]
  if (!prev?.jump) return false
  if (prev.jump === 'ds') return piece.measures[mi].segno
  return piece.measures.slice(0, mi).every((x) => x.intro)
}

/** Human readable "where are we" label for a playOrder index: pass number and jumps. */
export function orderLabels(piece: Piece): string[] {
  const seen = new Map<number, number>()
  let jumped = false
  return piece.playOrder.map((mi, k) => {
    const m = piece.measures[mi]
    if (k > 0 && jumpTaken(piece, k)) jumped = true
    const c = (seen.get(mi) ?? 0) + 1
    seen.set(mi, c)
    if (m.intro) return `Intro ${m.number.replace('X', '')}`
    let s = `Maat ${m.number}`
    if (m.ending) s += ` (volta ${m.ending.join(',')})`
    if (m.coda) s += ' · Coda'
    if (jumped) s += ' · na D.S./D.C.'
    else if (c > 1) s += ` · ${c}e keer`
    return s
  })
}
