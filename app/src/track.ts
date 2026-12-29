/**
 * The book track. At the book's tempo it plays as a decoded buffer on the clock of the AudioContext: the generated
 * trumpet, the clicks and the cursor then fall together with it to the sample (an <audio> element is off by a
 * different 5 to 30 ms at every start, measured 2026-12-29 with .tests/avsync.mjs). At another tempo the <audio>
 * element plays it, because only that can change the speed without changing the pitch; also as long as the track is
 * not decoded yet.
 */
export class TrackDeck {
  private audio = new Audio()
  private url = ''
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private buf: AudioBuffer | null = null
  private loading: string | null = null
  private node: AudioBufferSourceNode | null = null
  /** buffer: at context time `ctx` the track was at `track`; element: a smoothed line through currentTime */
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
    this.buf = null
    this.decode()
  }

  /** Decode in the background (needs the context, so after the first tap on play). */
  private decode() {
    const url = this.url, ctx = this.ctx
    if (!url || !ctx || this.buf || this.loading === url) return
    this.loading = url
    void fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => ctx.decodeAudioData(b))
      .then((b) => { if (this.url === url) this.buf = b }).catch(() => {}).finally(() => { if (this.loading === url) this.loading = null })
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
  get ended(): boolean { return this.node ? this.now() >= this.buf!.duration : this.audio.ended }

  start(at: number, rate: number) {
    this.halt()
    this.rate = rate
    this.playing = true
    if (rate === 1 && this.buf && this.ctx && this.gain) {
      const t = this.ctx.currentTime + 0.03
      const n = this.ctx.createBufferSource()
      n.buffer = this.buf
      n.connect(this.gain)
      n.start(t, at)
      this.node = n
      this.anchor = { ctx: t, track: at, rate: 1 }
    } else {
      this.audio.playbackRate = rate
      this.audio.currentTime = at
      void this.audio.play()
    }
  }

  setRate(rate: number) {
    if (rate === this.rate) return
    if (!this.playing) { this.rate = rate; return }
    if (this.node || (rate === 1 && this.buf)) this.start(this.now(), rate) // change between buffer and element
    else { this.rate = this.audio.playbackRate = rate; this.anchor = null }
  }

  private halt() {
    if (this.node) { try { this.node.stop() } catch { /* already ended */ } this.node.disconnect(); this.node = null }
    this.audio.pause()
    this.anchor = null
  }
  stop() { this.halt(); this.playing = false }

  /** Whether sound is coming out (an element can still be loading or stalled). */
  get running(): boolean { return this.playing && (!!this.node || !this.audio.paused) }

  /** Track position (s) on the clock of the context. */
  now(): number {
    const now = this.ctx!.currentTime, an = this.anchor
    if (this.node && an) return an.track + (now - an.ctx)
    // the element: currentTime is coarse and jittery (tens of ms), so a steady line that slowly follows it
    const a = this.audio, meas = a.currentTime, rate = a.playbackRate
    if (!an || a.paused || an.rate !== rate) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    const err = meas - (an.track + (now - an.ctx) * rate)
    if (Math.abs(err) > 0.12) { this.anchor = { ctx: now, track: meas, rate }; return meas }
    an.track += err * 0.05
    return an.track + (now - an.ctx) * rate
  }
}
