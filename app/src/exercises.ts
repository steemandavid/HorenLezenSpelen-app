/**
 * Special exercises from the book (SPEC §4.11) that work on the score of a piece:
 * - "Noem de notennamen": a note lights up, David picks its do-re-mi name.
 * - "Zet zelf de komma's": David taps where he breathes; afterwards the app compares with the
 *   book's commas (when the book prints them) or with its own proposal.
 */
import type { Note, Piece } from './types'
import { frac } from './types'
import { solfege } from './music'

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** Measure start in quarters, written order (intro measures left out). */
function starts(piece: Piece): Map<number, number> {
  const st = new Map<number, number>()
  let t = 0
  for (const m of piece.measures) {
    st.set(m.idx, t)
    if (!m.intro) t += frac(m.length)
  }
  return st
}

/** The notes in written order, without the intro and without the second half of a tie. */
export function writtenNotes(piece: Piece): Note[] {
  const st = starts(piece)
  return piece.notes
    .filter((n) => !piece.measures[n.measure].intro)
    .sort((a, b) => st.get(a.measure)! + frac(a.pos) - (st.get(b.measure)! + frac(b.pos)))
}

/** The names to choose from: the seven plain ones and every name that occurs, from low to high. */
export function nameChoices(piece: Piece): string[] {
  const seen = new Map<string, number>()
  for (const s of 'CDEFGAB') seen.set(solfege({ step: s, alter: 0 }), PC[s])
  for (const n of piece.notes) seen.set(solfege(n), PC[n.step] + n.alter + n.alter * 0.01)
  return [...seen.entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0])
}

/** Commas the book prints for this piece (note ids: the comma comes after that note). */
export const bookCommas = (piece: Piece): Set<string> => new Set(piece.notes.filter((n) => n.breath).map((n) => n.id))

/**
 * The app's proposal where to breathe, for pieces where the book leaves it to the player. At every
 * phrase boundary (2 measures in 4/4, 4 in shorter measures) it takes the best gap between two notes
 * up to one measure before it: after a long note, before shorter notes that lead into the next phrase.
 * Not inside a slur or a tie, not where a rest already gives time to breathe, and not when the last
 * breath (rest or comma) is less than six quarters ago. Tested against the commas the book does
 * print: about half of them are found exactly; the rest are a matter of taste.
 */
export function proposeCommas(piece: Piece): Set<string> {
  const st = starts(piece)
  const ev = writtenNotes(piece)
  const out = new Set<string>()
  const first = piece.measures.find((m) => !m.intro && !m.pickup)
  if (!first || ev.length < 2) return out
  const at = (n: Note) => st.get(n.measure)! + frac(n.pos)
  const end = (n: Note) => at(n) + frac(n.dur)
  const bar = frac(first.length)
  const t0 = st.get(first.idx)!
  const unit = (bar < 4 ? 4 : 2) * bar
  const cands: { n: Note; next: Note; b: number }[] = []
  const rests: number[] = []
  let slur = 0
  for (let i = 0; i < ev.length - 1; i++) {
    const n = ev[i], nx = ev[i + 1]
    if (n.slurStart) slur++
    if (n.slurStop) slur = Math.max(0, slur - 1)
    if (at(nx) > end(n) + 1e-6) { rests.push(at(nx)); continue }
    if (n.tieStart || slur) continue
    cands.push({ n, next: nx, b: at(nx) })
  }
  const last = at(ev[ev.length - 1])
  let lastBreath = t0
  for (let B = t0 + unit; B < last; B += unit) {
    const near = (x: number) => x >= B - bar - 0.25 && x <= B + 0.25
    lastBreath = Math.max(lastBreath, ...rests.filter((r) => r <= B + 0.25))
    if (rests.some((r) => r >= B - bar / 2 && r <= B + 0.25)) continue
    let best: { s: number; id: string } | null = null
    for (const c of cands) {
      if (!near(c.b)) continue
      const d = frac(c.n.dur)
      const s = d - 0.6 * Math.abs(B - c.b) + (frac(c.next.dur) < d ? 0.5 : 0)
      if (!best || s > best.s) best = { s, id: c.n.id }
    }
    if (best && B - lastBreath >= 6) { out.add(best.id); lastBreath = B }
  }
  return out
}

/** Order of the quiz: as written, or shuffled. */
export function quizOrder(piece: Piece, shuffle: boolean): Note[] {
  const ns = writtenNotes(piece).filter((n) => !n.tieStop)
  if (!shuffle) return ns
  const a = [...ns]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
