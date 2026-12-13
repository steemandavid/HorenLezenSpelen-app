import { midiToHz, sounding } from './music'
import { buildTimeline, type Timeline } from './timeline'
import type { Piece } from './types'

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
  private countInTicks: number[] = []
  // track mode
  private trackLoopStart = 0
  private trackLoopEnd = 0
  private scheduled = new Set<string>()
  private master: GainNode | null = null
  state: PlayState = { playing: false, k: 0, noteId: null, counting: false }
  onState: ((s: PlayState) => void) | null = null
  onLoop: (() => void) | null = null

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
    if (o.source === 'track' && this.canUseTrack()) this.startTrack()
    else this.startSynth(ctx.currentTime + 0.1)
    this.timer = window.setInterval(() => this.tick(), TICK_MS)
    const frame = () => { this.updateCursor(); this.raf = requestAnimationFrame(frame) }
    this.raf = requestAnimationFrame(frame)
  }

  /** Change tempo/clicks/volumes while playing (takes effect from the next loop for tempo). */
  update(o: Partial<PlayOptions>) {
    if (!this.o) return
    Object.assign(this.o, o)
    if (o.tempo && this.o.source === 'track') this.audio.playbackRate = Math.max(0.5, o.tempo)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    if (this.raf) cancelAnimationFrame(this.raf)
    this.timer = this.raf = null
    this.audio.pause()
    this.scheduled.clear()
    if (this.state.playing) {
      this.state = { playing: false, k: this.state.k, noteId: null, counting: false }
      this.onState?.(this.state)
    }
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
    const firstMeasure = this.tl.measures[0]
    const ciBeats = this.o.countIn ? this.countInBeats(firstMeasure.beats + firstMeasure.offsetBeats) : 0
    const beatSec = this.spq * firstMeasure.beatUnit
    this.countInTicks = []
    for (let i = 0; i < ciBeats; i++) {
      const t = at + i * beatSec
      this.countInTicks.push(t)
      this.click(t, 'bar', i === 0, true)
    }
    // pickup measures: the count-in continues over the missing beats
    this.t0 = at + ciBeats * beatSec + firstMeasure.offsetBeats * beatSec * (this.o.countIn ? 1 : 0)
    if (this.o.countIn) {
      for (let i = 0; i < firstMeasure.offsetBeats; i++) {
        const t = at + (ciBeats + i) * beatSec
        this.countInTicks.push(t)
        this.click(t, 'bar', false, true)
      }
    }
    this.nextNote = this.nextBar = this.nextRhythm = 0
  }

  private countInBeats(beatsPerBar: number) {
    return beatsPerBar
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
      if (this.o.barClick || b.intro) this.click(this.t0 + b.t * this.spq, 'bar', b.accent, !!b.intro)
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
    // lead-in: one measure of the track before the slice (or the track's own count-in)
    const lead = this.o.countIn ? (this.a > 0 ? this.trackTimeOf(this.a - 1) : tm.countIn.start) : this.trackTimeOf(this.a)
    this.trackLoopStart = Math.max(0, lead - 0.05)
    this.trackLoopEnd = this.trackTimeOf(this.b + 1)
    this.audio.playbackRate = Math.max(0.5, this.o.tempo)
    this.audio.volume = Math.min(1, this.o.synthVolume)
    this.audio.currentTime = this.trackLoopStart
    this.scheduled.clear()
    void this.audio.play()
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
    const cur = this.audio.currentTime
    if (cur >= this.trackLoopEnd - 0.01 || this.audio.ended) {
      if (this.o.loop) {
        this.onLoop?.()
        this.audio.currentTime = this.trackLoopStart
        this.scheduled.clear()
        if (this.audio.paused) void this.audio.play()
      } else { this.stop(); return }
    }
    if (this.audio.paused) return
    const rate = this.audio.playbackRate
    const horizon = cur + LOOKAHEAD * rate
    const sched = (key: string, trackT: number, kind: 'bar' | 'rhythm', accent: boolean) => {
      if (trackT < cur || trackT > horizon || this.scheduled.has(key)) return
      this.scheduled.add(key)
      this.click(ctx.currentTime + (trackT - cur) / rate, kind, accent)
    }
    if (this.o.barClick) {
      // bar ticks over lead-in measure too
      const tm = this.piece.audio!.timemap!
      const ks = [this.a - 1, ...this.tl.measures.map((m) => m.k)].filter((k) => k >= 0)
      for (const k of ks) {
        const m = this.piece.measures[this.piece.playOrder[k]]
        const ts = this.trackTimeOf(k), te = this.trackTimeOf(k + 1)
        const beats = m.beatsActual
        const off = m.pickup ? m.beats - beats : 0
        for (let j = 0; j < beats; j++) sched(`b${k}:${j}`, ts + (j * (te - ts)) / beats, 'bar', j + off === 0)
      }
      if (this.a === 0 && this.o.countIn) {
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
    let q: number // quarter position in slice
    let counting = false
    if (this.o.source === 'track' && this.canUseTrack()) {
      const cur = this.audio.currentTime
      const spans = this.tl.measures
      if (cur < this.trackTimeOf(this.a)) { counting = true; q = -1 } else {
        let s = spans[spans.length - 1]
        for (const sp of spans) if (this.trackTimeOf(sp.k) <= cur) s = sp
        const ts = this.trackTimeOf(s.k), te = this.trackTimeOf(s.k + 1)
        q = s.t + Math.min(1, (cur - ts) / (te - ts)) * s.len
      }
    } else {
      q = (this.ctx.currentTime - this.t0) / this.spq
      if (q < 0) counting = true
    }
    let noteId: string | null = null
    let k = this.state.k
    if (!counting) {
      // keep the event itself: after a repeat the same note ids occur again later in the timeline
      let last: Timeline['notes'][number] | null = null
      for (const n of this.tl.notes) if (n.t <= q + 1e-6) last = n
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
