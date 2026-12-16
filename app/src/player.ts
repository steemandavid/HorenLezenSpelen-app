import { midiToHz, sounding } from './music'
import type { VisTick } from './beats'
import { buildTimeline, type Timeline } from './timeline'
import { frac, type Piece } from './types'

export type Source = 'track' | 'synth' | 'both' | 'none'
const SOURCE_OF: Record<string, Source> = { '': 'none', track: 'track', synth: 'synth', 'track,synth': 'both' }

export interface PlayOptions {
  source: Source
  tempo: number // factor, 1 = book tempo
  barClick: boolean
  rhythmClick: boolean
  barVolume: number // 0..1
  rhythmVolume: number
  synthVolume: number
  countIn: boolean
  /**
   * Length of the count-in (SPEC §4.4): 0 = as in the book (the count-in of the recording, or one bar),
   * 1 or 2 = that many bars. From the start with the book track it is always the count-in of the recording.
   */
  countInBars?: number
  loop: boolean
  rhythmOnly: boolean // synth plays every note on one pitch
  /** duet: the other voice sounds (klapduet: as claps) */
  partner?: boolean
  partnerVolume?: number
  /** the trumpet sound: generated, or one of the sets of recordings in public/klank/ (choice of David, 2026-12-16) */
  voice?: Voice
}

export type Voice = 'synth' | 'FluidR3_GM' | 'MusyngKite' | 'FatBoy'
export const VOICES: { id: Voice; label: string }[] = [
  { id: 'synth', label: 'A · gegenereerd' }, { id: 'FluidR3_GM', label: 'B · FluidR3' },
  { id: 'MusyngKite', label: 'C · Musyng Kite' }, { id: 'FatBoy', label: 'D · FatBoy' },
]
/** sounding pitches of the recordings (written F#3..C6 on a Bb trumpet) */
export const VOICE_RANGE = [52, 82]
/** each set as loud as the generated sound (measured mean level of the recordings) */
const VOICE_GAIN: Record<string, number> = { FluidR3_GM: 0.6 / 0.026, MusyngKite: 0.6 / 0.016, FatBoy: 0.6 / 0.012 }
export const voiceUrl = (set: Voice, midi: number) => `klank/${set}/${midi}.mp3`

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
/** Beats in the first measure of the play order (a pickup has fewer than a full bar). */
function leadBeatsOf0(P: Piece): number {
  const m = P.measures[P.playOrder[0]]
  return Math.round(frac(m.length) / (4 / m.beatType))
}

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
  private nextPartner = 0
  private partnerNotes: Timeline['notes'] = []
  // track mode
  private trackLoopStart = 0
  /** repeats so far: a phrase counts in before its first pass only (the whole piece counts in every time) */
  private pass = 0
  private trackLoopEnd = 0
  private scheduled = new Set<string>()
  private master: GainNode | null = null
  // the book track also goes through the AudioContext: then it leaves the device along the same path (and with the
  // same delay) as the clicks and the generated trumpet; through the <audio> element alone, a tablet or a Bluetooth
  // speaker can add a delay of its own to the track only
  private trackGain: GainNode | null = null
  // smoothed track clock: audio.currentTime is coarse and jittery (tens of ms); clicks, trumpet and cursor follow a
  // steady line through the context clock that slowly follows currentTime (and jumps on a seek or a stall)
  private anchor: { ctx: number; track: number; rate: number } | null = null
  /** decoded recordings per set and sounding pitch */
  private samples = new Map<string, AudioBuffer | Promise<AudioBuffer | null> | null>()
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

  /**
   * Load the recordings of a set (in the background; until a note is there, the generated sound plays it).
   * Resolves when all are there.
   */
  async loadVoice(set: Voice | undefined): Promise<void> {
    if (!set || set === 'synth') return
    const ctx = this.ensureCtx()
    const jobs: Promise<unknown>[] = []
    for (let m = VOICE_RANGE[0]; m <= VOICE_RANGE[1]; m++) {
      const k = `${set}/${m}`
      if (this.samples.has(k)) { const v = this.samples.get(k); if (v instanceof Promise) jobs.push(v); continue }
      const p = fetch(voiceUrl(set, m)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => ctx.decodeAudioData(b)).then((buf) => (this.samples.set(k, buf), buf)).catch(() => (this.samples.set(k, null), null))
      this.samples.set(k, p)
      jobs.push(p)
    }
    await Promise.all(jobs)
  }

  private ensureCtx() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.9
      this.master.connect(this.ctx.destination)
      try {
        const src = this.ctx.createMediaElementSource(this.audio)
        this.trackGain = this.ctx.createGain()
        src.connect(this.trackGain)
        this.trackGain.connect(this.ctx.destination)
      } catch { this.trackGain = null }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
    return this.ctx
  }

  setPiece(piece: Piece) {
    this.stop()
    this.piece = piece
    // the same track again (a solo was edited): do not load it anew
    if (piece.audio && !this.audio.src.endsWith(piece.audio.file)) this.audio.src = piece.audio.file
  }

  get bpm(): number {
    return this.piece.tempo ?? this.piece.audio?.timemap?.bpm ?? 90
  }

  canUseTrack(): boolean {
    return !!this.piece.audio?.timemap
  }

  /** What sounds: the book track, the generated trumpet, or both. Without a usable track the synth takes over. */
  private wants(): { track: boolean; synth: boolean } {
    const s = this.o?.source ?? 'none'
    const track = (s === 'track' || s === 'both') && this.canUseTrack()
    return { track, synth: s === 'synth' || s === 'both' || (s === 'track' && !track) }
  }

  /** The source option from two switches: book track on/off and trumpet on/off (both off = silent). */
  static sourceOf(track: boolean, synth: boolean): Source {
    return SOURCE_OF[[track ? 'track' : '', synth ? 'synth' : ''].filter(Boolean).join(',')]
  }

  start(a: number, b: number, o: PlayOptions) {
    this.stop()
    const ctx = this.ensureCtx()
    this.a = a; this.b = b; this.o = { ...o }
    this.pass = 0
    this.tl = buildTimeline(this.piece, a, b)
    this.partnerNotes = this.piece.partner?.length
      ? buildTimeline({ ...this.piece, notes: this.piece.partner, rests: [] }, a, b).notes : []
    this.state = { playing: true, k: a, noteId: null, counting: false }
    const { track } = this.wants()
    if (track) this.startTrack()
    else this.startSynth(ctx.currentTime + 0.1)
    this.visTicks = this.buildVisTicks(track)
    this.timer = window.setInterval(() => this.tick(), TICK_MS)
    // one clock reading per frame for both the cursor and the lit beat, so that they never disagree
    const frame = () => { const c = this.clock(); this.updateCursor(c); this.onClock?.(c.q); this.raf = requestAnimationFrame(frame) }
    this.raf = requestAnimationFrame(frame)
  }

  /** Change tempo/clicks/volumes while playing (takes effect from the next loop for tempo). */
  update(o: Partial<PlayOptions>) {
    if (!this.o) return
    Object.assign(this.o, o)
    if (o.tempo !== undefined && this.wants().track) { this.audio.playbackRate = Math.max(0.5, this.o.tempo); this.anchor = null }
  }

  /** Track position (s) on the smoothed track clock. */
  private trackNow(): number {
    const a = this.audio, meas = a.currentTime, rate = a.playbackRate, now = this.ctx!.currentTime
    const an = this.anchor
    if (!an || a.paused || an.rate !== rate) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    const err = meas - (an.track + (now - an.ctx) * rate)
    if (Math.abs(err) > 0.12) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    an.track += err * 0.05
    return an.track + (now - an.ctx) * rate
  }

  /** How far the sound that is heard now lags behind the context clock (s). */
  private outLag(): number {
    return this.ctx ? this.ctx.outputLatency || this.ctx.baseLatency || 0 : 0
  }

  stop() {
    this.onClock?.(null)
    if (this.timer) clearInterval(this.timer)
    if (this.raf) cancelAnimationFrame(this.raf)
    this.timer = this.raf = null
    this.audio.pause()
    this.anchor = null
    this.scheduled.clear()
    if (this.state.playing) {
      this.state = { playing: false, k: this.state.k, noteId: null, counting: false }
      this.onState?.(this.state)
    }
  }

  /**
   * Whether this pass counts in: always for the whole piece, for a phrase only the first time (wish of David,
   * 2026-12-16: time to get from the play button to the trumpet; the repeats follow without a count-in).
   */
  private counts(): boolean {
    if (!this.o.countIn) return false
    return this.pass === 0 || (this.a === 0 && this.b >= this.piece.playOrder.length - 1)
  }

  /** Quarter position in the slice on the visual clock (negative = count-in); null when nothing moves. */
  private clock(): { q: number | null; counting: boolean } {
    if (!this.tl || !this.state.playing) return { q: null, counting: false }
    const u = this.tl.measures[0].beatUnit
    if (this.wants().track) {
      if (this.audio.paused) return { q: null, counting: false }
      // what is heard now: through the context, the track lags its own position by the output latency
      const cur = this.trackNow() - (this.trackGain ? this.outLag() * this.audio.playbackRate : 0)
      if (cur < this.trackTimeOf(this.a) && !this.counts()) {
        // a repeat without count-in starts a hair before the phrase: not a count-in
        const s0 = this.tl.measures[0], ts = this.trackTimeOf(s0.k), te = this.trackTimeOf(s0.k + 1)
        return { q: ((cur - ts) / (te - ts)) * s0.len, counting: false }
      }
      if (cur < this.trackTimeOf(this.a)) {
        if (this.a > 0) {
          // the measures before the slice are the count-in
          let q = 0
          for (let k = this.a - 1; k >= this.leadK(); k--) {
            const len = frac(this.piece.measures[this.piece.playOrder[k]].length)
            const ts = this.trackTimeOf(k), te = this.trackTimeOf(k + 1)
            q -= len
            if (cur >= ts || (k === this.leadK() && !this.leadIn().extra)) return { q: q + Math.max(0, Math.min(1, (cur - ts) / (te - ts))) * len, counting: true }
          }
          // before measure 0: the count-in of the recording
          const tm0 = this.piece.audio!.timemap!
          return { q: q + ((cur - this.trackTimeOf(0)) / tm0.beatPeriod) * u, counting: true }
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
    const q = (this.ctx!.currentTime - this.outLag() - this.t0) / this.spq
    return { q, counting: q < 0 && this.counts() } // the gap before a repeat is no count-in
  }

  /** Metronome ticks of the slice in slice quarters: the timeline ticks plus the count-in. */
  private buildVisTicks(track: boolean): VisTick[] {
    const v: VisTick[] = []
    const P = this.piece
    const order = P.playOrder
    for (const b of this.tl.barTicks) v.push({ kind: 'bar', t: b.t, accent: b.accent, m: order[b.k!], j: b.j! })
    for (const r of this.tl.rhythmTicks) v.push({ kind: 'rhythm', t: r.t, accent: false, m: -1, j: 0, id: r.id })
    const u = this.tl.measures[0].beatUnit
    if (!this.counts()) return v.sort((x, y) => x.t - y.t)
    const lead = this.a > 0 ? this.leadIn() : null
    const leadBeats = lead ? order.slice(lead.k0, this.a).reduce((s, mi) => s + frac(P.measures[mi].length) / u, 0) : 0
    if (lead && (track || (!lead.extra && Math.abs(leadBeats - this.bookCountIn()) < 1e-6))) {
      // the real measure(s) before the slice, lit on the score (with the track: plus the count-in of the recording)
      let t0 = 0
      for (let k = this.a - 1; k >= this.leadK(); k--) {
        const mi = order[k]
        const m = P.measures[mi]
        const len = frac(m.length)
        t0 -= len
        const beats = m.beatsActual
        const off = m.pickup ? m.beats - beats : 0
        for (let j = 0; j < beats; j++) v.push({ kind: 'bar', t: t0 + (j * len) / beats, accent: j + off === 0, m: mi, j: j + off })
      }
      const n = lead.extra, bb = P.measures[order[0]].beats
      for (let i = 0; i < n; i++) {
        // counted in bars back from measure 0 (a pickup counts as the end of a bar)
        const fromEnd = n - i, j = (((bb - leadBeatsOf0(P) - fromEnd) % bb) + bb) % bb
        v.push({ kind: 'bar', t: t0 - fromEnd * u, accent: j === 0, m: -1, j: i, label: String(j + 1), countIndex: i, beatUnit: u })
      }
      return v.sort((x, y) => x.t - y.t)
    }
    // from the first measure: the count-in of the book, counted in bars ("1 2 3 4 | 1 2"), shown in the header
    const n = this.bookCountIn(track)
    const beats = P.measures[order[this.a]].beats
    for (let i = 0; i < n; i++) {
      v.push({ kind: 'bar', t: -(n - i) * u, accent: i % beats === 0, m: -1, j: i, label: String((i % beats) + 1), countIndex: i, beatUnit: u })
    }
    return v.sort((x, y) => x.t - y.t)
  }

  /**
   * Beats of the count-in before the first measure, as in the book. With a book track that is the
   * count-in of the recording (e.g. Carmen: "half half kwart kwart" = 6 beats before the pickup si, sib);
   * without one full bar, plus the beats a pickup measure lacks.
   */
  private bookCountIn(track = false): number {
    const tm = this.piece.audio?.timemap
    const f = this.tl.measures[0]
    const bars = this.o.countInBars || 0
    if (this.a === 0 && tm && (track || !bars)) return tm.countIn.beats
    if (!bars) return f.beats + f.offsetBeats
    // whole bars, plus the beats a pickup lacks (as the book counts: "1 2 3 4 | 1 2" before a pickup on 3)
    return bars * (f.beats + f.offsetBeats) + f.offsetBeats
  }

  /** The trumpet sound chosen under Metronoom (set by the app; also before anything has been played). */
  voiceOf: () => Voice | undefined = () => 'synth'

  /** Play one written note (lesson screen, fingering chart) in the chosen trumpet sound. */
  preview(writtenMidi: number, seconds = 1.2) {
    const ctx = this.ensureCtx()
    const set = this.voiceOf() ?? 'synth'
    if (set !== 'synth') {
      // the recording of this note not there yet: load the set first (a failed load falls back to the generated sound)
      const v = this.samples.get(`${set}/${sounding(writtenMidi)}`)
      if (v === undefined || v instanceof Promise) { void this.loadVoice(set).then(() => this.preview(writtenMidi, seconds)); return }
    }
    const keep = this.o
    this.o = { ...(this.o ?? {}), synthVolume: 0.9, rhythmOnly: false, voice: set } as PlayOptions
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
    if (this.counts()) {
      // a click on every beat of the count-in, even with the bar click off (it is the count-in)
      const n = this.bookCountIn()
      const beats = this.piece.measures[this.piece.playOrder[this.a]].beats
      for (let i = 0; i < n; i++) this.click(at + i * beatSec, 'bar', i % beats === 0, true)
      this.t0 = at + n * beatSec
    }
    this.nextNote = this.nextBar = this.nextRhythm = this.nextPartner = 0
  }

  /** The timeline being played (quarters from the start of the slice) and the seconds per quarter. */
  get timeline(): Timeline | null { return this.state.playing ? this.tl : null }
  get secPerQuarter(): number { return this.spq }

  private tick() {
    if (!this.ctx) return
    if (this.wants().track) return this.tickTrack()
    const until = this.ctx.currentTime + LOOKAHEAD
    const tl = this.tl
    while (this.nextNote < tl.notes.length && this.t0 + tl.notes[this.nextNote].t * this.spq < until) {
      const n = tl.notes[this.nextNote++]
      if (n.attack && this.wants().synth) {
        if (this.piece.type === 'klapduet') this.clap(this.t0 + n.t * this.spq, true) // your own voice: a brighter clap
        else this.playNote(this.t0 + n.t * this.spq, n)
      }
    }
    while (this.nextPartner < this.partnerNotes.length && this.t0 + this.partnerNotes[this.nextPartner].t * this.spq < until) {
      const n = this.partnerNotes[this.nextPartner++]
      if (!n.attack || !this.o.partner) continue
      if (this.piece.type === 'klapduet') this.clap(this.t0 + n.t * this.spq)
      else this.playNote(this.t0 + n.t * this.spq, n, this.spq, this.o.partnerVolume ?? 0.7, true)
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
        this.pass++
        this.visTicks = this.buildVisTicks(false)
        this.onLoop?.()
        this.startSynth(endT + 0.02)
      } else this.stop()
    }
  }

  private playNote(at: number, n: Timeline['notes'][number], spq = this.spq, volume = this.o.synthVolume, partner = false) {
    const ctx = this.ctx!
    const midi = this.o.rhythmOnly && !partner ? 69 : sounding(n.midi)
    const f = midiToHz(midi)
    let len = n.dur * spq
    if (n.staccato) len *= 0.45
    else if (!n.slurToNext) len *= 0.88
    else len *= 1.0
    // the dynamics layer: p sounds clearly softer than f (about half)
    const peak = 0.07 + 0.4 * n.level * (n.accent ? 1.25 : 1)
    const vol = peak * volume * (partner ? 0.8 : 1)
    // a recording of a real trumpet (the other voice of a duet stays generated, so the voices differ)
    const set = this.o.voice
    const buf = set && set !== 'synth' && !partner && !(this.o.rhythmOnly) ? this.samples.get(`${set}/${midi}`) : null
    if (buf instanceof AudioBuffer) return this.playSample(at, buf, len, vol * VOICE_GAIN[set!], !n.attack)
    // brass-like: saw + square through a filter whose cutoff rises with the attack;
    // the other voice of a duet is rounder (triangle), so the two voices are easy to tell apart
    const o1 = ctx.createOscillator(); o1.type = partner ? 'triangle' : 'sawtooth'; o1.frequency.value = f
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

  /**
   * One note from a recording: the attack of the recording (a slurred note without a new attack starts a bit
   * into it, softly), cut to length; a note longer than the recording holds its steady middle part (loop).
   */
  private playSample(at: number, buf: AudioBuffer, len: number, vol: number, slurIn: boolean) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource(); src.buffer = buf
    if (len > buf.duration - 0.25) { src.loop = true; src.loopStart = 0.8; src.loopEnd = Math.max(1, buf.duration - 0.4) }
    const env = ctx.createGain()
    env.gain.setValueAtTime(slurIn ? 0.0001 : vol, at)
    if (slurIn) env.gain.linearRampToValueAtTime(vol, at + 0.03)
    env.gain.setValueAtTime(vol, at + Math.max(0.03, len - 0.04))
    env.gain.linearRampToValueAtTime(0.0001, at + len + 0.04)
    src.connect(env).connect(this.master!)
    src.start(at, slurIn ? 0.04 : 0); src.stop(at + len + 0.06)
  }

  /** A hand clap (klapduet): a short burst of filtered noise. */
  private clap(at: number, own = false) {
    const ctx = this.ctx!
    const len = 0.09
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3)
    const src = ctx.createBufferSource(); src.buffer = buf
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = own ? 2600 : 1100; bp.Q.value = 0.8
    const g = ctx.createGain(); g.gain.value = 1.4 * (own ? this.o.synthVolume : this.o.partnerVolume ?? 0.7)
    src.connect(bp).connect(g).connect(this.master!)
    src.start(at)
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
  /**
   * The lead-in before a phrase: one bar (as in the book) or the chosen number of bars, counted in beats of the
   * phrase's first measure. It takes the measures before the phrase (k0 = the first one); when those are too short
   * (a phrase from measure 1 after a pickup of two eighths), the rest comes from the count-in of the recording
   * (`extra` beats before measure 0).
   */
  private leadIn(): { k0: number; extra: number } {
    const P = this.piece, order = P.playOrder
    const first = P.measures[order[this.a]]
    const need = Math.max(1, this.o.countInBars || 1) * first.beats
    let got = 0, k = this.a
    while (k > 0 && got < need - 1e-6) { k--; const m = P.measures[order[k]]; got += frac(m.length) / (4 / m.beatType) }
    const tm = P.audio?.timemap
    const extra = got < need - 1e-6 && tm ? Math.min(tm.countIn.beats, Math.round(need - got)) : 0
    return { k0: k, extra }
  }
  private leadK(): number { return this.leadIn().k0 }

  private trackTimeOf(k: number): number {
    const tm = this.piece.audio!.timemap!
    return k < tm.starts.length ? tm.starts[k] : tm.end
  }

  private startTrack() {
    const tm = this.piece.audio!.timemap!
    // lead-in: the count-in of the recording ("Tel: 1 2 3", as in the book) before the first measure,
    // or one measure of the track before a phrase
    this.trackLoopStart = this.trackLead()
    this.trackLoopEnd = this.trackTimeOf(this.b + 1)
    this.audio.playbackRate = Math.max(0.5, this.o.tempo)
    // with the generated trumpet on top, the track (accompaniment and its own trumpet) steps back a little
    const vol = Math.min(1, this.o.synthVolume * (this.wants().synth ? 0.7 : 1))
    if (this.trackGain) { this.trackGain.gain.value = vol; this.audio.volume = 1 } else this.audio.volume = vol
    this.audio.currentTime = this.trackLoopStart
    this.anchor = null
    this.scheduled.clear()
    void this.audio.play()
  }

  /** Where the track starts this pass: the count-in of the recording, the bar(s) before a phrase, or the phrase itself. */
  private trackLead(): number {
    const tm = this.piece.audio!.timemap!
    let lead = this.trackTimeOf(this.a)
    if (this.counts()) {
      if (this.a === 0) lead = tm.countIn.start
      else {
        const { k0, extra } = this.leadIn()
        lead = extra ? Math.max(tm.countIn.start, this.trackTimeOf(0) - extra * tm.beatPeriod) : this.trackTimeOf(k0)
      }
    }
    return Math.max(0, lead - 0.05)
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
    let cur = this.audio.paused ? this.audio.currentTime : this.trackNow()
    if (cur >= this.trackLoopEnd - 0.01 || this.audio.ended) {
      if (this.o.loop) {
        this.pass++
        this.trackLoopStart = this.trackLead()
        this.visTicks = this.buildVisTicks(true)
        this.onLoop?.()
        this.audio.currentTime = cur = this.trackLoopStart
        this.anchor = null
        this.scheduled.clear()
        if (this.audio.paused) void this.audio.play()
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
    if (this.o.barClick) {
      // bar ticks over lead-in measure too
      const tm = this.piece.audio!.timemap!
      const lead: number[] = []
      if (this.counts()) for (let k = this.leadK(); k < this.a; k++) lead.push(k)
      const ks = [...lead, ...this.tl.measures.map((m) => m.k)].filter((k) => k >= 0)
      // before a phrase near the start: the beats of the recording's count-in too
      const extra = this.a > 0 && this.counts() ? this.leadIn().extra : 0
      for (let j = 1; j <= extra; j++) sched(`x${j}`, this.trackTimeOf(0) - j * tm.beatPeriod, 'bar', false)
      for (const k of ks) {
        const m = this.piece.measures[this.piece.playOrder[k]]
        const ts = this.trackTimeOf(k), te = this.trackTimeOf(k + 1)
        const beats = m.beatsActual
        const off = m.pickup ? m.beats - beats : 0
        for (let j = 0; j < beats; j++) sched(`b${k}:${j}`, ts + (j * (te - ts)) / beats, 'bar', j + off === 0)
      }
    }
    // the count-in of the recording is audible on its own: our bar click only joins in when the bar click is on
    // (always adding it made the count-in sound double)
    if (this.a === 0 && this.counts() && this.o.barClick) {
      const tm = this.piece.audio!.timemap!
      for (let j = 0; j < tm.countIn.beats; j++) {
        sched(`c${j}`, tm.countIn.start + j * tm.beatPeriod, 'bar', j % this.piece.measures[0].beats === 0)
      }
    }
    if (this.o.rhythmClick) {
      this.tl.rhythmTicks.forEach((r, i) => sched(`r${i}`, this.quarterToTrack(r.t), 'rhythm', false))
    }
    // the generated trumpet plays along with the track: the accompaniment and the trumpet together,
    // as the piece should sound (scheduled on the track's clock, a little ahead like the clicks)
    if (this.wants().synth) {
      this.tl.notes.forEach((n, i) => {
        if (!n.attack || this.scheduled.has(`s${i}`)) return
        const t1 = this.quarterToTrack(n.t), t2 = this.quarterToTrack(n.t + n.dur)
        if (t1 < cur - 0.03 || t1 > horizon) return
        this.scheduled.add(`s${i}`)
        const seconds = Math.max(0.06, (t2 - t1) / rate)
        this.playNote(ctx.currentTime + (t1 - cur) / rate, n, seconds / n.dur)
      })
    }
  }

  // ---------------- cursor ----------------
  private updateCursor(c = this.clock()) {
    if (!this.ctx || !this.state.playing) return
    const { q: clockQ, counting } = c
    const q = clockQ ?? 0 // quarter position in slice
    let noteId: string | null = null
    let k = this.state.k
    if (!counting) {
      // keep the event itself: after a repeat the same note ids occur again later in the timeline
      let last: Timeline['notes'][number] | Timeline['rests'][number] | null = null
      // the same margin as the lit beat (beats.ts): a note and its beat light up in the same frame
      const eps = 1e-3
      for (const n of this.tl.notes) if (n.t <= q + eps) last = n
      for (const r of this.tl.rests) if (r.t <= q + eps && (!last || r.t >= last.t)) last = r
      for (const m of this.tl.measures) if (m.t <= q + eps) k = m.k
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
