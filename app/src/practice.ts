/**
 * Practice time per piece (wish of David, 2026-12-15; SPEC §4.13).
 * Counts from opening a piece until closing it. Every action (tap, key, scroll, setting, play/stop)
 * keeps the session going; the time between two actions counts when it is at most 5 minutes. After
 * 5 minutes without an action, or when the screen goes off, practising is over: the time after the
 * last action does not count.
 */
export const IDLE_MS = 5 * 60 * 1000

export class PracticeClock {
  private pieceId: string | null = null
  private last = 0 // time of the last action; 0 = no session
  private credit: (pieceId: string, ms: number) => void
  private now: () => number
  constructor(credit: (pieceId: string, ms: number) => void, now = () => Date.now()) {
    this.credit = credit
    this.now = now
  }

  /** A piece is opened in the practice screen: the session starts. */
  open(pieceId: string) {
    if (this.pieceId === pieceId && this.last) return
    this.close()
    this.pieceId = pieceId
    this.last = this.now()
  }

  /** The piece is closed (other piece, other tab): count until the last action. */
  close() {
    this.pieceId = null
    this.last = 0
  }

  /** Something was done in the practice screen. */
  action() {
    if (!this.pieceId) return
    const t = this.now()
    if (this.last && t - this.last <= IDLE_MS) this.credit(this.pieceId, t - this.last)
    this.last = t // after a longer pause: a new session starts now
  }

  /** The screen goes off / the app goes to the background: practising is over. */
  hidden() { this.last = 0 }

  /** Back in the app with the piece still open: a new session starts. */
  visible() { if (this.pieceId) this.last = this.now() }

  /** Time of the running session that is not counted yet (shown live, counted at the next action). */
  pending(): number {
    if (!this.pieceId || !this.last) return 0
    const d = this.now() - this.last
    return d <= IDLE_MS ? d : 0
  }

  get current() { return this.pieceId }
}

/** "1 u 05 min", "12 min", "45 s" */
export function fmtDuration(secs: number): string {
  const s = Math.round(secs)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} u ${String(m % 60).padStart(2, '0')} min`
}
