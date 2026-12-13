import { midiToHz, sounding } from './music'
import type { VisTick } from './beats'
import { buildTimeline, type Timeline } from './timeline'
import { frac, type Piece } from './types'

export type Source = 'track' | 'synth' | 'none'

export interface PlayOptions {
  source: Source
  tempo: number // factor, 1 = book tempo
  barClick: boolean
  rhythmClick: boolean
  barVolume: number // 0..1
  rhythmVolume: number
  synthVolume: number
  countIn: boolean
  loop: boolean
  rhythmOnly: boolean // synth plays every note on one pitch
}

export interface PlayState {
  playing: boolean
  k: number // current playOrder index
  noteId: string | null
  counting: boolean // in count-in
}

const LOOKAHEAD = 0.15
const TICK_MS = 25

/**
 * Plays a slice [a..b] of the play order with:
 *  - generated trumpet sound (synth) or the book track (HTMLAudioElement, time-stretched)
 *  - a bar metronome (beats, accent on 1) and a rhythm metronome (every note onset),
 *    on clearly different pitches.
 */
export class Player {
  ctx: AudioContext | null = null
  private audio = new Audio()
  private timer: number | null = null
  private raf: number | null = null
  private tl!: Timeline
  private piece!: Piece
  private a = 0
  private b = 0
  private o!: PlayOptions
  // synth mode
  private t0 = 0 // ctx time of slice start (quarter 0)
  private spq = 0.5 // seconds per quarter (after tempo)
  private nextNote = 0
  private nextBar = 0
  private nextRhythm = 0
  // track mode: a silent lead-in (the rests of a pickup measure) before the track starts
  private trackStartAt: number | null = null
  private waitStart = 0
  private leadSec = 0
  // track mode
  private trackLoopStart = 0
  private trackLoopEnd = 0
  private scheduled = new Set<string>()
  private master: GainNode | null = null
  state: PlayState = { playing: false, k: 0, noteId: null, counting: false }
  onState: ((s: PlayState) => void) | null = null
  onLoop: (() => void) | null = null
  onClock: ((q: number | null) => void) | null = null // every frame while "playing": quarter position for the visible metronome
  /** Ticks of the slice being played, including the count-in (negative t). */
  visTicks: VisTick[] = []

  constructor() {
    this.audio.preload = 'auto'
    ;(this.audio as any).preservesPitch = true
  }

  private ensureCtx() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.9
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
    return this.ctx
  }

  setPiece(piece: Piece) {
    this.stop()
    this.piece = piece
    if (piece.audio) this.audio.src = piece.audio.file
  }

  get bpm(): number {
    return this.piece.tempo ?? this.piece.audio?.timemap?.bpm ?? 90
  }

  canUseTrack(): boolean {
    return !!this.piece.audio?.timemap
  }

  start(a: number, b: number, o: PlayOptions) {
    this.stop()
    const ctx = this.ensureCtx()
    this.a = a; this.b = b; this.o = { ...o }
    this.tl = buildTimeline(this.piece, a, b)
    this.state = { playing: true, k: a, noteId: null, counting: false }
    const track = o.source === 'track' && this.canUseTrack()
    if (track) this.startTrack()
    else this.startSynth(ctx.currentTime + 0.1)
    this.visTicks = this.buildVisTicks(track)
    this.timer = window.setInterval(() => this.tick(), TICK_MS)
    const frame = () => { this.updateCursor(); this.onClock?.(this.clock().q); this.raf = requestAnimationFrame(frame) }
    this.raf = requestAnimationFrame(frame)
  }

  /** Change tempo/clicks/volumes while playing (takes effect from the next loop for tempo). */
  update(o: Partial<PlayOptions>) {
    if (!this.o) return
    Object.assign(this.o, o)
    if (o.tempo && this.o.source === 'track') this.audio.playbackRate = Math.max(0.5, o.tempo)
  }

  stop() {
    this.onClock?.(null)
    if (this.timer) clearInterval(this.timer)
    if (this.raf) cancelAnimationFrame(this.raf)
    this.timer = this.raf = null
    this.audio.pause()
    this.trackStartAt = null
    this.scheduled.clear()
    if (this.state.playing) {
      this.state = { playing: false, k: this.state.k, noteId: null, counting: false }
      this.onState?.(this.state)
    }
  }

  /** Quarter position in the slice on the visual clock (negative = count-in); null when nothing moves. */
  private clock(): { q: number | null; counting: boolean } {
    if (!this.tl || !this.state.playing) return { q: null, counting: false }
    const u = this.tl.measures[0].beatUnit
    if (this.o.source === 'track' && this.canUseTrack()) {
      if (this.audio.paused) {
        if (this.trackStartAt === null) return { q: null, counting: false }
        // the silent rests before the track starts
        const lag = this.ctx!.outputLatency || this.ctx!.baseLatency || 0
        const perBeat = (this.piece.audio!.timemap!.beatPeriod / this.audio.playbackRate)
        return { q: -this.tl.measures[0].offsetBeats * u + ((this.ctx!.currentTime - lag - this.waitStart) / perBeat) * u, counting: true }
      }
      const cur = this.audio.currentTime
      if (cur < this.trackTimeOf(this.a)) {
        if (this.a > 0) {
          // the measure before the slice is the count-in
          const mi = this.piece.playOrder[this.a - 1]
          const len = frac(this.piece.measures[mi].length)
          const ts = this.trackTimeOf(this.a - 1), te = this.trackTimeOf(this.a)
          return { q: -len + Math.max(0, (cur - ts) / (te - ts)) * len, counting: true }
        }
        const tm = this.piece.audio!.timemap!
        return { q: ((cur - tm.countIn.start) / tm.beatPeriod - tm.countIn.beats) * u, counting: true }
      }
      let s = this.tl.measures[this.tl.measures.length - 1]
      for (const sp of this.tl.measures) if (this.trackTimeOf(sp.k) <= cur) s = sp
      const ts = this.trackTimeOf(s.k), te = this.trackTimeOf(s.k + 1)
      return { q: s.t + Math.min(1, (cur - ts) / (te - ts)) * s.len, counting: false }
    }
    // what is audible now lags the context clock by the output latency
    const lag = this.ctx!.outputLatency || this.ctx!.baseLatency || 0
    const q = (this.ctx!.currentTime - lag - this.t0) / this.spq
    return { q, counting: q < 0 }
  }

  /** Metronome ticks of the slice in slice quarters: the timeline ticks plus the count-in. */
  private buildVisTicks(track: boolean): VisTick[] {
    const v: VisTick[] = []
    const P = this.piece
    const order = P.playOrder
    for (const b of this.tl.barTicks) v.push({ kind: 'bar', t: b.t, accent: b.accent, m: order[b.k!], j: b.j! })
    for (const r of this.tl.rhythmTicks) v.push({ kind: 'rhythm', t: r.t, accent: false, m: -1, j: 0, id: r.id })
    const u = this.tl.measures[0].beatUnit
    if (this.a === 0) {
      // the beats of the pickup measure are the last beats of the count-in bar in the header
      for (const t of v) if (t.kind === 'bar' && t.m >= 0 && P.measures[t.m].pickup) { t.countIndex = t.j; t.beatUnit = u }
    }
    if (this.isPickupStart() && this.o.countIn) {
      // ... its missing beats come first, as rests
      const n = this.tl.measures[0].offsetBeats
      for (let i = 0; i < n; i++) v.push({ kind: 'bar', t: -(n - i) * u, accent: false, m: -1, j: i, label: String(i + 1), rest: true, countIndex: i, beatUnit: u })
      return v.sort((x, y) => x.t - y.t)
    }
    if (!this.o.countIn) return v.sort((x, y) => x.t - y.t)
    if (track) {
      if (this.a > 0) {
        // one real measure of the track before the slice
        const k = this.a - 1, mi = order[k]
        const m = P.measures[mi]
        const len = frac(m.length)
        const beats = m.beatsActual
        const off = m.pickup ? m.beats - beats : 0
        for (let j = 0; j < beats; j++) v.push({ kind: 'bar', t: -len + (j * len) / beats, accent: j + off === 0, m: mi, j: j + off })
      } else {
        // the track's own count-in ("Tel: 1 2 3")
        const tm = P.audio!.timemap!
        const beats = P.measures[order[0]].beats
        for (let j = 0; j < tm.countIn.beats; j++) {
          v.push({ kind: 'bar', t: (j - tm.countIn.beats) * u, accent: j % beats === 0, m: -1, j, label: String((j % beats) + 1), countIndex: j, beatUnit: u })
        }
      }
    } else {
      // one full bar: the beats the pickup measure lacks come after the count
      const m0 = this.tl.measures[0]
      const total = m0.beats + m0.offsetBeats
      for (let i = 0; i < total; i++) {
        v.push({ kind: 'bar', t: -(total - i) * u, accent: i === 0, m: -1, j: i, label: String(i + 1), countIndex: i, beatUnit: u })
      }
    }
    return v.sort((x, y) => x.t - y.t)
  }

  /** Play one written note (lesson screen, fingering chart). */
  preview(writtenMidi: number, seconds = 1.2) {
    const ctx = this.ensureCtx()
    const keep = this.o
    this.o = { ...(this.o ?? {}), synthVolume: 0.9, rhythmOnly: false } as PlayOptions
    const spq = this.spq
    this.spq = seconds
    this.playNote(ctx.currentTime + 0.05, {
      k: 0, id: '', t: 0, dur: 1, midi: writtenMidi, level: 0.65, staccato: false, accent: false, slurToNext: true, attack: true,
    })
    this.spq = spq
    this.o = keep
  }

  // ---------------- synth mode ----------------
  private startSynth(at: number) {
    this.spq = 60 / (this.bpm * this.o.tempo) * 1 // quarter-based tempo
    const f = this.tl.measures[0]
    const beatSec = this.spq * f.beatUnit
    this.t0 = at
    if (this.o.countIn) {
      if (this.isPickupStart()) {
        // a piece that starts with a pickup is counted as one full bar: its missing beats are silent rests
        this.t0 = at + f.offsetBeats * beatSec
      } else {
        // one bar of clicks (a pickup later in the piece keeps its own beats after them)
        const n = f.beats + f.offsetBeats
        for (let i = 0; i < n; i++) this.click(at + i * beatSec, 'bar', i === 0, true)
        this.t0 = at + n * beatSec
      }
    }
    this.nextNote = this.nextBar = this.nextRhythm = 0
  }

  /** The slice starts at the beginning of the piece, on a pickup measure. */
  private isPickupStart(): boolean {
    const f = this.tl?.measures[0]
    return this.a === 0 && !!f && f.offsetBeats > 0
  }

  private tick() {
    if (!this.ctx) return
    if (this.o.source === 'track' && this.canUseTrack()) return this.tickTrack()
    const until = this.ctx.currentTime + LOOKAHEAD
    const tl = this.tl
    while (this.nextNote < tl.notes.length && this.t0 + tl.notes[this.nextNote].t * this.spq < until) {
      const n = tl.notes[this.nextNote++]
      if (n.attack && this.o.source === 'synth') this.playNote(this.t0 + n.t * this.spq, n)
    }
    while (this.nextBar < tl.barTicks.length && this.t0 + tl.barTicks[this.nextBar].t * this.spq < until) {
      const b = tl.barTicks[this.nextBar++]
      // intro rests are counted audibly even with the bar click off (nothing else sounds there)
      if (this.o.barClick || b.intro || b.countIn) this.click(this.t0 + b.t * this.spq, 'bar', b.accent, !!b.intro)
    }
    while (this.nextRhythm < tl.rhythmTicks.length && this.t0 + tl.rhythmTicks[this.nextRhythm].t * this.spq < until) {
      const r = tl.rhythmTicks[this.nextRhythm++]
      if (this.o.rhythmClick) this.click(this.t0 + r.t * this.spq, 'rhythm', false)
    }
    const endT = this.t0 + tl.total * this.spq
    if (this.ctx.currentTime >= endT) {
      if (this.o.loop) {
        this.onLoop?.()
        this.startSynth(endT + 0.02)
      } else this.stop()
    }
  }

  private playNote(at: number, n: Timeline['notes'][number]) {
    const ctx = this.ctx!
    const midi = this.o.rhythmOnly ? 69 : sounding(n.midi)
    const f = midiToHz(midi)
    let len = n.dur * this.spq
    if (n.staccato) len *= 0.45
    else if (!n.slurToNext) len *= 0.88
    else len *= 1.0
    const peak = 0.12 + 0.28 * n.level * (n.accent ? 1.25 : 1)
    const vol = peak * this.o.synthVolume
    // brass-like: saw + square through a filter whose cutoff rises with the attack
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f * 1.003
    const g2 = ctx.createGain(); g2.gain.value = 0.35
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = 2
    const env = ctx.createGain()
    const attack = n.slurToNext || n.staccato ? 0.02 : 0.04
    filt.frequency.setValueAtTime(f * 1.5, at)
    filt.frequency.linearRampToValueAtTime(f * (3 + 5 * n.level), at + attack * 2)
    filt.frequency.linearRampToValueAtTime(f * (2.5 + 3 * n.level), at + len)
    env.gain.setValueAtTime(0.0001, at)
    env.gain.linearRampToValueAtTime(vol, at + attack)
    env.gain.linearRampToValueAtTime(vol * 0.8, at + Math.max(attack + 0.01, len - 0.03))
    env.gain.linearRampToValueAtTime(0.0001, at + len + 0.03)
    o1.connect(filt); o2.connect(g2).connect(filt); filt.connect(env).connect(this.master!)
    o1.start(at); o2.start(at); o1.stop(at + len + 0.05); o2.stop(at + len + 0.05)
  }

  /** bar click: low wood tone (accent higher); rhythm click: high, short. */
  private click(at: number, kind: 'bar' | 'rhythm', accent: boolean, force = false) {
    const ctx = this.ctx!
    const vol = kind === 'bar' ? this.o.barVolume : this.o.rhythmVolume
    if (!force && vol <= 0) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = kind === 'bar' ? 'triangle' : 'square'
    o.frequency.value = kind === 'bar' ? (accent ? 1320 : 880) : 2637
    const peak = (kind === 'bar' ? 0.6 : 0.18) * Math.max(vol, force ? 0.6 : 0)
    const len = kind === 'bar' ? 0.06 : 0.03
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(peak, at + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    o.connect(g).connect(this.master!)
    o.start(at); o.stop(at + len + 0.01)
  }

  // ---------------- track mode ----------------
  private trackTimeOf(k: number): number {
    const tm = this.piece.audio!.timemap!
    return k < tm.starts.length ? tm.starts[k] : tm.end
  }

  private startTrack() {
    const tm = this.piece.audio!.timemap!
    const pickup = this.isPickupStart()
    // lead-in: the rests of a pickup measure (silent, and the track's own count-in is skipped),
    // or one measure of the track before the slice, or the track's own count-in
    const lead = this.o.countIn ? (this.a > 0 || pickup ? this.trackTimeOf(this.a) : tm.countIn.start) : this.trackTimeOf(this.a)
    this.trackLoopStart = Math.max(0, lead - 0.05)
    this.trackLoopEnd = this.trackTimeOf(this.b + 1)
    this.audio.playbackRate = Math.max(0.5, this.o.tempo)
    this.audio.volume = Math.min(1, this.o.synthVolume)
    this.leadSec = this.o.countIn && pickup ? this.tl.measures[0].offsetBeats * this.tl.measures[0].beatUnit * (tm.beatPeriod / this.audio.playbackRate) : 0
    this.beginTrack()
  }

  /** Start (or restart after a loop) at the lead-in; with a silent lead-in the track starts a little later. */
  private beginTrack() {
    this.audio.currentTime = this.trackLoopStart
    this.scheduled.clear()
    this.trackStartAt = null
    if (this.leadSec > 0) {
      this.audio.pause()
      this.waitStart = this.ctx!.currentTime
      this.trackStartAt = this.waitStart + this.leadSec
    } else void this.audio.play()
  }

  /** Track time (s) of a quarter position inside slice measure span. */
  private quarterToTrack(t: number): number {
    const spans = this.tl.measures
    let s = spans[0]
    for (const sp of spans) if (sp.t <= t + 1e-9) s = sp
    const ts = this.trackTimeOf(s.k)
    const te = this.trackTimeOf(s.k + 1)
    return ts + ((t - s.t) / s.len) * (te - ts)
  }

  private tickTrack() {
    const ctx = this.ctx!
    if (this.trackStartAt !== null) {
      // silent lead-in running: start the track when the rests are over
      if (ctx.currentTime >= this.trackStartAt - 0.02) { this.trackStartAt = null; void this.audio.play() }
      return
    }
    const cur = this.audio.currentTime
    if (cur >= this.trackLoopEnd - 0.01 || this.audio.ended) {
      if (this.o.loop) {
        this.onLoop?.()
        this.beginTrack()
      } else { this.stop(); return }
    }
    if (this.audio.paused) return
    const rate = this.audio.playbackRate
    const horizon = cur + LOOKAHEAD * rate
    const sched = (key: string, trackT: number, kind: 'bar' | 'rhythm', accent: boolean, force = false) => {
      if (trackT < cur || trackT > horizon || this.scheduled.has(key)) return
      this.scheduled.add(key)
      this.click(ctx.currentTime + (trackT - cur) / rate, kind, accent, force)
    }
    // the beats of a pickup at the start of the piece are counted, even with the bar click off
    const pickup = this.isPickupStart()
    if (this.o.barClick || pickup) {
      // bar ticks over lead-in measure too
      const tm = this.piece.audio!.timemap!
      const ks = [this.a - 1, ...this.tl.measures.map((m) => m.k)].filter((k) => k >= 0)
      for (const k of ks) {
        const m = this.piece.measures[this.piece.playOrder[k]]
        const ts = this.trackTimeOf(k), te = this.trackTimeOf(k + 1)
        const beats = m.beatsActual
        const off = m.pickup ? m.beats - beats : 0
        for (let j = 0; j < beats; j++) sched(`b${k}:${j}`, ts + (j * (te - ts)) / beats, 'bar', j + off === 0, pickup && k === 0)
      }
      if (this.a === 0 && this.o.countIn && this.o.barClick && !pickup) {
        for (let j = 0; j < tm.countIn.beats; j++) {
          sched(`c${j}`, tm.countIn.start + j * tm.beatPeriod, 'bar', j % this.piece.measures[0].beats === 0)
        }
      }
    }
    if (this.o.rhythmClick) {
      this.tl.rhythmTicks.forEach((r, i) => sched(`r${i}`, this.quarterToTrack(r.t), 'rhythm', false))
    }
  }

  // ---------------- cursor ----------------
  private updateCursor() {
    if (!this.ctx || !this.state.playing) return
    const { q: clockQ, counting } = this.clock()
    const q = clockQ ?? 0 // quarter position in slice
    let noteId: string | null = null
    let k = this.state.k
    if (!counting) {
      // keep the event itself: after a repeat the same note ids occur again later in the timeline
      let last: Timeline['notes'][number] | Timeline['rests'][number] | null = null
      for (const n of this.tl.notes) if (n.t <= q + 1e-6) last = n
      for (const r of this.tl.rests) if (r.t <= q + 1e-6 && (!last || r.t >= last.t)) last = r
      for (const m of this.tl.measures) if (m.t <= q + 1e-6) k = m.k
      if (last) {
        noteId = last.id
        if (q > last.t + last.dur) noteId = null // in a rest
      }
    }
    if (noteId !== this.state.noteId || k !== this.state.k || counting !== this.state.counting) {
      this.state = { playing: true, k, noteId, counting }
      this.onState?.(this.state)
    }
  }
}
