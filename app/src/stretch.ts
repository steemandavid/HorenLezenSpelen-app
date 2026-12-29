/**
 * Plays a decoded track at another speed with the pitch unchanged, on the clock of the AudioContext.
 *
 * The browser's own way (playbackRate with preservesPitch on an <audio> element) moves attacks by up to some 20 ms and
 * its clock is only known roughly; here every output sample has a known place on the context clock. Overlap-add
 * (WSOLA): windows of the original are laid over each other at the new distance, each shifted a little so that it
 * continues the wave before it. The shift is the only thing that could move an attack, so windows around an attack are
 * not shifted freely: they are taken such that the attack comes out at exactly its own time divided by the speed, and
 * sounds once and undivided.
 */
const HOP = 0.022 // s between windows in the output (each window is twice as long)
const SEEK = 0.011 // s: how far a window may shift to continue the wave

/** Attacks (s) in a track: sudden jumps in the energy of the high frequencies. */
export function findAttacks(buf: AudioBuffer): Float64Array {
  const sr = buf.sampleRate, L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L
  const w = Math.round(sr * 0.0007), m = Math.floor((L.length - 2) / w), e = new Float32Array(m)
  let p1 = 0, p2 = 0
  for (let i = 0, k = 0; i < m; i++) {
    let s = 0
    for (let j = 0; j < w; j++, k++) { const v = L[k] + R[k], d = v - 2 * p1 + p2; p2 = p1; p1 = v; s += d * d }
    e[i] = Math.sqrt(s / w)
  }
  const out: number[] = [], span = 700 // about a second for the local level
  let sum = 0, last = -1e9
  for (let i = 0; i < Math.min(span, m); i++) sum += e[i]
  for (let i = 12; i < m; i++) {
    if (i + span < m) sum += e[i + span]
    if (i - span >= 0) sum -= e[i - span]
    let before = 0
    for (let j = 1; j <= 12; j++) before = Math.max(before, e[i - j])
    if (e[i] > 2 * before && e[i] > (0.6 * sum) / (2 * span) && i - last > 0.045 / 0.0007) { out.push((i * w) / sr); last = i }
  }
  return Float64Array.from(out)
}

/** One run of the stretched track from `from` (s in the track) at `rate`: next() gives the following HOP of output. */
export class Stretcher {
  readonly hop: number
  private n = 0 // number of the next window
  private prev = 0 // where the previous window was taken (samples)
  private tail: Float32Array[]
  private win: Float32Array
  private seek: number
  private low: Float32Array
  constructor(private buf: AudioBuffer, private attacks: Float64Array, private from: number, private rate: number, low: { data: Float32Array }) {
    this.hop = Math.round(buf.sampleRate * HOP)
    this.seek = Math.round(buf.sampleRate * SEEK)
    this.win = Float32Array.from({ length: this.hop }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / this.hop)) // fades in; mirrored it fades out
    this.tail = Array.from({ length: buf.numberOfChannels }, () => new Float32Array(this.hop))
    this.low = low.data
  }

  /** Track time (s) at the start of output hop n. */
  private src(n: number) { return this.from + ((n * this.hop) / this.buf.sampleRate) * this.rate }

  /** Where window n (samples; it covers hops n and n + 1) is taken from. */
  private place(n: number): number {
    const sr = this.buf.sampleRate, S = this.src(n), H = this.hop / sr
    const want = Math.round(S * sr)
    if (n === 0) return want
    // an attack a comes out at (a - from) / rate; seen from the start of this window that is t seconds in
    const A = this.attacks
    let lo = 0, hi = A.length
    const first = S - 0.004 * this.rate
    while (lo < hi) { const c = (lo + hi) >> 1; if (A[c] < first) lo = c + 1; else hi = c }
    if (lo < A.length && (A[lo] - S) / this.rate <= 2 * H + 0.002) return Math.round((A[lo] - (A[lo] - S) / this.rate) * sr)
    // no attack belongs in this window: then it may not contain one either (that would sound as an echo beside it)
    const min = lo > 0 ? Math.round((A[lo - 1] + 0.004) * sr) : -Infinity
    const max = lo < A.length ? Math.round((A[lo] - 0.003) * sr) - 2 * this.hop : Infinity
    const from = Math.max(min, Math.min(want - this.seek, max - this.seek)), to = Math.max(from, Math.min(max, Math.max(want + this.seek, min + this.seek)))
    // otherwise: the shift that best continues the previous window, searched on a coarse copy, then finely
    const cont = this.prev + this.hop, D = DECIMATE, low = this.low, len = Math.floor((this.hop * 1.2) / D)
    if (cont >= from && cont <= to && Math.abs(this.rate - 1) < 1e-6) return cont
    const c0 = Math.round(cont / D), w0 = Math.round(from / D), sk = Math.floor((to - from) / D)
    let best = -Infinity, at = 0
    for (let k = 0; k <= sk; k++) {
      let xy = 0, yy = 1e-9
      for (let i = 0; i < len; i++) { const x = low[c0 + i] || 0, y = low[w0 + k + i] || 0; xy += x * y; yy += y * y }
      const v = xy / Math.sqrt(yy)
      if (v > best) { best = v; at = k }
    }
    const L = this.buf.getChannelData(0), mid = from + at * D
    best = -Infinity; let fine = mid
    for (let k = -D; k <= D; k++) {
      if (mid + k < from || mid + k > to) continue
      let xy = 0, yy = 1e-9
      for (let i = 0; i < this.hop; i += 3) { const x = L[cont + i] || 0, y = L[mid + k + i] || 0; xy += x * y; yy += y * y }
      const v = xy / Math.sqrt(yy)
      if (v > best) { best = v; fine = mid + k }
    }
    return fine
  }

  /** Write the next hop of output into `out` (one array per channel) from position `pos`. */
  next(out: Float32Array[], pos: number) {
    const p = this.place(this.n), H = this.hop
    for (let c = 0; c < out.length; c++) {
      const x = this.buf.getChannelData(c), t = this.tail[c], o = out[c]
      for (let i = 0; i < H; i++) {
        const w = this.win[i]
        o[pos + i] = t[i] + (this.n === 0 ? 1 : w) * (x[p + i] || 0)
        t[i] = this.win[H - 1 - i] * (x[p + H + i] || 0)
      }
    }
    this.prev = p
    this.n++
  }
}

export const DECIMATE = 8
/** Coarse mono copy of the track for the search. */
export function coarse(buf: AudioBuffer): Float32Array {
  const L = buf.getChannelData(0), n = Math.floor(L.length / DECIMATE), y = new Float32Array(n)
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < DECIMATE; j++) s += L[i * DECIMATE + j]; y[i] = s / DECIMATE }
  return y
}
