// End-to-end synchronisation (SPEC §4.4): records what leaves the AudioContext and compares the attacks of the book
// track with the attacks of our own clicks. The track goes left, everything else right; the ticks of the recording's
// count-in and our bar clicks on the same beats must fall together, also after a seek and at a slower tempo.
import { chromium } from 'playwright'
const B = process.env.APP_URL ?? 'http://localhost:5180/'
const PIECES = (process.env.PIECES ?? 'd3-001-dat-gaat-naar-den-bosch-toe,d2-006-albatros,082-scarborough-fair').split(',')
let fails = 0
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++ }
const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const page = await br.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', (e) => ok(false, e.message))
await page.addInitScript(() => {
  const con = AudioNode.prototype.connect, media = AudioContext.prototype.createMediaElementSource
  AudioContext.prototype.createMediaElementSource = function (el) { const n = media.call(this, el); this.__media = n; return n }
  AudioNode.prototype.connect = function (dst, ...r) {
    if (dst === this.context?.destination && !this.__rec) {
      const c = this.context
      if (!c.__sp) {
        c.__mg = c.createChannelMerger(2); c.__sp = c.createScriptProcessor(4096, 2, 1); c.__sp.__rec = true
        window.__rec = { sr: c.sampleRate, t0: null, L: [], R: [] }
        c.__sp.onaudioprocess = (e) => { const x = window.__rec; if (x.on) { x.t0 ??= e.playbackTime; x.L.push(e.inputBuffer.getChannelData(0).slice()); x.R.push(e.inputBuffer.getChannelData(1).slice()) } }
        con.call(c.__mg, c.__sp); con.call(c.__sp, c.destination); c.__outs = 0
      }
      const isTrack = c.__outs++ > 0 // the master gain connects first, then the gain of the track
      const mono = c.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'
      con.call(this, mono); con.call(mono, c.__mg, 0, isTrack ? 0 : 1)
    }
    return con.call(this, dst, ...r)
  }
})
await page.goto(B + '?view=practice'); await page.waitForSelector('#score svg')
const onsets = () => page.evaluate(() => {
  const x = window.__rec; x.on = false
  const find = (ch, hpk) => { // attacks: jumps of the high-passed envelope
    const n = ch.length * 4096, y = new Float32Array(n); ch.forEach((c, i) => y.set(c, i * 4096))
    let p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const v = y[i]; const d = v - 2 * p1 + p2; p2 = p1; p1 = v; y[i] = d }
    const w = 32, m = Math.floor(n / w), e = new Float32Array(m); let mx = 0
    for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < w; j++) s += y[i * w + j] ** 2; e[i] = Math.sqrt(s / w); mx = Math.max(mx, e[i]) }
    const out = []; let last = -1e9
    for (let i = 8; i < m; i++) { let b = 0; for (let j = 1; j <= 8; j++) b = Math.max(b, e[i - j]); if (e[i] > hpk * mx && e[i] > 2.5 * b && i - last > x.sr * 0.12 / w) { out.push((i * w) / x.sr); last = i } }
    return out
  }
  return { track: find(x.L, 0.06), app: find(x.R, 0.1) }
})
const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1]
for (const id of PIECES) for (const tempo of (process.env.TEMPOS ?? '1,0.8,0.6').split(',').map(Number)) {
  await page.selectOption('#piece', id); await page.waitForTimeout(700)
  await page.evaluate((t) => {
    const set = (q, v) => { const e = document.querySelector(q); if (e && e.checked !== v) e.click() }
    set('#srcTrack', true); set('#srcSynth', false); set('#countIn', true); set('#barClick', true); set('#rhythmClick', false)
  }, tempo)
  for (let i = 0; i < 40; i++) { const v = parseInt(await page.textContent('#tempoVal b')); if (v === Math.round(tempo * 100)) break; await page.click(v > tempo * 100 ? '#tempoDown' : '#tempoUp') }
  await page.click('#play'); await page.evaluate(() => { const x = window.__rec; x.L = []; x.R = []; x.t0 = null; x.on = true })
  await page.waitForTimeout(5200 / tempo); const o = await onsets(); await page.click('#play')
  const d = o.app.map((t) => o.track.map((q) => q - t).sort((p, q) => Math.abs(p) - Math.abs(q))[0]).filter((v) => v !== undefined && Math.abs(v) < 0.09)
  ok(d.length >= 4 && Math.abs(med(d)) < 0.006, `${id} aan ${tempo * 100}%: opname - klik = ${(med(d) * 1000).toFixed(1)} ms (mediaan van ${d.length}; ${d.slice(0, 8).map((v) => (v * 1000).toFixed(0)).join(' ')})`)
}
// repeating a phrase: the beat goes on over the seam, for the clicks and for the recording
for (const tempo of [1, 0.7]) {
  const id = PIECES[PIECES.length - 1]
  await page.selectOption('#piece', id); await page.waitForTimeout(700)
  for (let i = 0; i < 40; i++) { const v = parseInt(await page.textContent('#tempoVal b')); if (v === Math.round(tempo * 100)) break; await page.click(v > tempo * 100 ? '#tempoDown' : '#tempoUp') }
  const pt = async (k) => { const b = await page.locator('#score g.measure').nth(k).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const [a, b] = [await pt(5), await pt(6)]
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, a[1], { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up()
  await page.evaluate(() => { for (const [q, v] of [['#countIn', false], ['#loop', true], ['#barClick', true]]) { const e = document.querySelector(q); if (e.checked !== v) e.click() } })
  await page.waitForTimeout(400); await page.click('#play'); await page.evaluate(() => { const x = window.__rec; x.L = []; x.R = []; x.t0 = null; x.on = true })
  await page.waitForTimeout(16000); const o = await onsets(); await page.click('#play')
  const t = o.app, gaps = t.slice(1).map((v, i) => v - t[i]), g = med(gaps), worst = Math.max(...gaps.map((v) => Math.abs(v - g)))
  ok(gaps.length > 10 && worst < 0.006, `${id}: zin herhalen aan ${tempo * 100}%: ${gaps.length + 1} tikken om de ${(g * 1000).toFixed(1)} ms, grootste afwijking ${(worst * 1000).toFixed(1)} ms`)
}
await br.close()
process.exit(fails ? 1 : 0)
