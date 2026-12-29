import { Stretcher, coarse, findAttacks } from './stretch'

const FADE = 0.003 // s, at the seams between two runs
const AHEAD = 1.5 // s of stretched sound kept ready (also enough for the slow timers of a hidden tab)
const HOPS = 6 // hops per piece of stretched sound

/** One uninterrupted run of the decoded track: from `track` (s) at context time `ctx`. */
interface Run { ctx: number; track: number; rate: number; out: GainNode; nodes: AudioBufferSourceNode[]; st?: Stretcher; next: number }

/**
 * The book track, as a decoded buffer on the clock of the AudioContext: the generated trumpet, the clicks and the
 * cursor fall together with it to the sample, at every tempo (at another tempo than the book's, stretch.ts changes the
 * speed and keeps every attack in its place). An <audio> element is off by a different 5 to 30 ms at every start
 * (measured 2026-12-29 with .tests/avsync.mjs); it only plays as long as the track is not decoded.
 */
export class TrackDeck {
  private audio = new Audio()
  private url = ''
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private buf: AudioBuffer | null = null
  private attacks: Float64Array | null = null
  private low: { data: Float32Array } | null = null
  private loading: string | null = null
  private run: Run | null = null
  private pump = 0
  /** element: a smoothed line through currentTime */
  private anchor: { ctx: number; track: number; rate: number } | null = null
  private rate = 1
  playing = false

  constructor() {
    this.audio.preload = 'auto'
    ;(this.audio as any).preservesPitch = true
  }

  /** Connect to the context: then the element leaves the device along the same path as the clicks. */
  attach(ctx: AudioContext) {
    this.ctx = ctx
    try {
      const src = ctx.createMediaElementSource(this.audio)
      this.gain = ctx.createGain()
      src.connect(this.gain)
      this.gain.connect(ctx.destination)
    } catch { this.gain = null }
    this.decode()
  }

  setUrl(url: string) {
    if (url === this.url) return
    this.url = url
    this.audio.src = url
    this.buf = this.attacks = this.low = null
    this.decode()
  }

  /** Decode in the background (needs the context, so after the first tap on play). */
  private decode() {
    const url = this.url, ctx = this.ctx
    if (!url || !ctx || this.buf || this.loading === url) return
    this.loading = url
    void fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => ctx.decodeAudioData(b))
      .then((b) => { if (this.url === url) this.buf = b; this.analyse() }).catch(() => {}).finally(() => { if (this.loading === url) this.loading = null })
  }
  /** Resolves when the track is decoded, or after `ms` (then the element plays it). */
  async ready(ms: number) {
    this.decode()
    const until = performance.now() + ms
    while (!this.buf && this.loading === this.url && performance.now() < until) await new Promise((r) => setTimeout(r, 25))
  }

  set volume(v: number) {
    if (this.gain) { this.gain.gain.value = v; this.audio.volume = 1 } else this.audio.volume = v
  }
  /** Whether the output latency of the context applies to the track. */
  get throughContext(): boolean { return !!this.gain }
  get speed(): number { return this.rate }
  get ended(): boolean { return this.run ? this.now() >= this.buf!.duration : this.audio.ended }

  private analyse() {
    if (this.attacks || !this.buf) return
    this.attacks = findAttacks(this.buf)
    this.low = { data: coarse(this.buf) }
  }

  /**
   * Play from `at` (s in the track). `when` (context time) lets the new run take over from the one that is playing at
   * that exact moment, without a gap: the repeat of a phrase stays in time.
   */
  start(at: number, rate: number, when?: number) {
    this.rate = rate
    this.playing = true
    const ctx = this.ctx
    if (!this.buf || !ctx || !this.gain) {
      this.halt()
      this.audio.playbackRate = rate
      this.audio.currentTime = at
      void this.audio.play()
      return
    }
    // on a whole sample: the pieces of stretched sound then join up exactly
    const sr = ctx.sampleRate, t = Math.ceil(Math.max(when ?? 0, ctx.currentTime + 0.01) * sr) / sr
    if (when !== undefined && t > when) at += (t - when) * rate // too late for that moment: go on where it would be now
    this.halt(when !== undefined ? t : undefined)
    const out = ctx.createGain()
    out.gain.setValueAtTime(0, 0)
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(1, t + FADE)
    out.connect(this.gain)
    const run: Run = { ctx: t, track: at, rate, out, nodes: [], next: 0 }
    this.run = run
    if (rate === 1) {
      const n = ctx.createBufferSource()
      n.buffer = this.buf
      n.connect(out)
      n.start(t, at)
      run.nodes.push(n)
    } else {
      this.analyse()
      run.st = new Stretcher(this.buf, this.attacks!, at, rate, this.low!)
      this.fill()
      this.pump = window.setInterval(() => this.fill(), 60)
    }
  }

  /** Keep the stretched sound ready some time ahead (the first moments at once, the rest in small helpings). */
  private fill() {
    const run = this.run, ctx = this.ctx!, buf = this.buf
    if (!run?.st || !buf) return
    const sr = ctx.sampleRate, len = run.st.hop * HOPS, end = ((buf.duration - run.track) / run.rate) * sr
    for (let k = 0; k < 4 && run.next < end && run.ctx + run.next / sr < ctx.currentTime + AHEAD; k++) {
      const b = ctx.createBuffer(buf.numberOfChannels, len, sr)
      const ch = Array.from({ length: buf.numberOfChannels }, (_, c) => b.getChannelData(c))
      for (let i = 0; i < HOPS; i++) run.st.next(ch, i * run.st.hop)
      const n = ctx.createBufferSource()
      n.buffer = b
      n.connect(run.out)
      n.start(run.ctx + run.next / sr)
      n.onended = () => { n.disconnect(); run.nodes = run.nodes.filter((x) => x !== n) }
      run.nodes.push(n)
      run.next += len
    }
  }

  setRate(rate: number) {
    if (rate === this.rate) return
    if (!this.playing) { this.rate = rate; return }
    if (this.run) { // the new tempo takes over a moment later, from the place where the track is then
      const when = Math.max(this.ctx!.currentTime + 0.02, this.run.ctx)
      this.start(this.run.track + (when - this.run.ctx) * this.run.rate, rate, when)
    } else if (this.buf) this.start(this.now(), rate)
    else { this.rate = this.audio.playbackRate = rate; this.anchor = null }
  }

  /** Context time at which the running track reaches position `track` (null: the element plays, unknown). */
  timeOf(track: number): number | null {
    return this.run ? this.run.ctx + (track - this.run.track) / this.run.rate : null
  }

  private halt(at?: number) {
    clearInterval(this.pump)
    const run = this.run, ctx = this.ctx
    this.run = null
    if (run && ctx) {
      const t = Math.max(at ?? 0, ctx.currentTime)
      run.out.gain.cancelScheduledValues(t)
      run.out.gain.setValueAtTime(t < run.ctx ? 0 : 1, t)
      run.out.gain.linearRampToValueAtTime(0, t + FADE)
      for (const n of run.nodes) { try { n.stop(t + FADE) } catch { /* already ended */ } }
      setTimeout(() => run.out.disconnect(), (t - ctx.currentTime) * 1000 + 200)
    }
    this.audio.pause()
    this.anchor = null
  }
  stop() { this.halt(); this.playing = false }

  /** Whether sound is coming out (an element can still be loading or stalled). */
  get running(): boolean { return this.playing && (!!this.run || !this.audio.paused) }

  /** Track position (s) on the clock of the context. */
  now(): number {
    const now = this.ctx!.currentTime, an = this.anchor, run = this.run
    if (run) return run.track + (now - run.ctx) * run.rate
    // the element: currentTime is coarse and jittery (tens of ms), so a steady line that slowly follows it
    const a = this.audio, meas = a.currentTime, rate = a.playbackRate
    if (!an || a.paused || an.rate !== rate) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    const err = meas - (an.track + (now - an.ctx) * rate)
    if (Math.abs(err) > 0.12) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    an.track += err * 0.05
    return an.track + (now - an.ctx) * rate
  }
}
