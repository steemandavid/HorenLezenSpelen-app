/**
 * Duets and klapduets (SPEC §4.11): David chooses the voice he plays (stem 1 or 2; the staves stay as in the book), the app plays
 * the other one; with a klapduet he can tap his rhythm on the screen and sees per note
 * "te vroeg / op tijd / te laat".
 */
import type { Note, Piece } from './types'
import type { Player } from './player'
import type { ScoreView } from './score'

/**
 * The piece with David playing voice 2: the staves keep their place (voice 1 on top, as in the book),
 * the notes change roles, so the cursor, beats and layers follow the lower staff and the app plays voice 1.
 */
export function playVoice2(piece: Piece): Piece {
  if (!piece.partner?.length) return piece
  // the structure (repeats, jumps) of voice 1 stays; the notes change places
  return { ...piece, notes: piece.partner as Note[], partner: piece.notes, voicePart: 1 }
}

export type TapResult = 'ok' | 'early' | 'late'

/** Tapping along with your own rhythm (klapduet). */
export class Tapper {
  on = false
  private marks = new Map<string, TapResult>()
  private at = { q: 0, ms: 0 }
  /** within this many seconds of the note = on time */
  static readonly WINDOW = 0.09

  constructor(private player: Player, private score: ScoreView, private out: HTMLElement) {}

  /** The player's clock, every frame (quarters from the start of the slice). */
  clock(q: number | null) {
    if (q === null) return
    const beat = Math.floor(q * 2) !== Math.floor(this.at.q * 2)
    this.at = { q, ms: performance.now() }
    if (this.on && beat) this.paint() // the count of missed notes runs along
  }

  /** The current quarter, between two frames. */
  now(): number {
    return this.at.q + (performance.now() - this.at.ms) / 1000 / this.player.secPerQuarter
  }

  reset() {
    this.marks.clear()
    this.paint()
  }

  tap() {
    const tl = this.player.timeline
    if (!this.on || !tl) return
    const spq = this.player.secPerQuarter
    const q = this.now()
    if (q < -0.5) return // still counting in
    let best: { id: string; d: number } | null = null
    for (const n of tl.notes) {
      if (!n.attack) continue
      const d = q - n.t
      if (!best || Math.abs(d) < Math.abs(best.d)) best = { id: n.id, d }
    }
    if (!best) return
    const sec = best.d * spq
    const r: TapResult = Math.abs(sec) <= Tapper.WINDOW ? 'ok' : sec < 0 ? 'early' : 'late'
    if (!this.marks.has(best.id)) this.marks.set(best.id, r) // the first tap on a note counts
    this.paint()
    this.flash(r)
  }

  /** Colours on the notes and the count of this pass. */
  paint() {
    document.querySelectorAll('#score g.note.tap-ok, #score g.note.tap-early, #score g.note.tap-late')
      .forEach((e) => e.classList.remove('tap-ok', 'tap-early', 'tap-late'))
    for (const [id, r] of this.marks) this.score.noteEl(id)?.classList.add(`tap-${r}`)
    const c = { ok: 0, early: 0, late: 0 }
    for (const r of this.marks.values()) c[r]++
    // missed: notes that went by more than half a quarter ago without a tap
    const q = this.player.timeline ? this.now() : -1
    const missed = this.player.timeline?.notes.filter((n) => n.attack && n.t < q - 0.5 && !this.marks.has(n.id)).length ?? 0
    this.out.querySelector('.tapsum')!.innerHTML = this.on
      ? `<b class="ok">${c.ok} op tijd</b> · <b class="early">${c.early} te vroeg</b> · <b class="late">${c.late} te laat</b> · ${missed} gemist`
      : ''
  }

  private flash(r: TapResult) {
    const b = this.out.querySelector<HTMLElement>('#tapBtn')
    if (!b) return
    b.dataset.r = r
    b.textContent = r === 'ok' ? 'Op tijd' : r === 'early' ? 'Te vroeg' : 'Te laat'
    window.setTimeout(() => { if (b.dataset.r === r) { b.textContent = 'Tik'; delete b.dataset.r } }, 450)
  }
}
