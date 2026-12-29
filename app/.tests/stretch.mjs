// The tempo change of src/stretch.ts on real tracks: every attack of the original must come out at its own time divided
// by the speed, once. Needs ffmpeg. Usage: node .tests/stretch.mjs [deel1/track82.mp3 ...]
import { execFileSync } from 'node:child_process'
import { transformWithOxc } from 'vite'
import fs from 'node:fs'
const src = new URL('../src/stretch.ts', import.meta.url)
const js = (await transformWithOxc(fs.readFileSync(src, 'utf8'), src.pathname)).code
const { Stretcher, findAttacks, coarse } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
const files = process.argv.length > 2 ? process.argv.slice(2) : ['deel1/track82.mp3', 'deel2/track06.mp3', 'deel2/track71.mp3', 'deel3/track44.mp3', 'deel3/track01.mp3']
const sr = 48000
const buffer = (ch) => ({ sampleRate: sr, numberOfChannels: ch.length, length: ch[0].length, duration: ch[0].length / sr, getChannelData: (c) => ch[c] })
const q = (a, p) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN
let fails = 0
for (const f of files) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', new URL(`../public/audio/${f}`, import.meta.url).pathname, '-t', '40', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), b = buffer([x])
  const at = findAttacks(b), low = { data: coarse(b) }
  for (const rate of [0.5, 0.7, 0.8, 0.9, 1.2]) {
    const st = new Stretcher(b, at, 0, rate, low), n = Math.floor((x.length / rate) / st.hop) - 2, y = new Float32Array(n * st.hop)
    const t0 = performance.now(); for (let i = 0; i < n; i++) st.next([y], i * st.hop); const ms = performance.now() - t0
    const out = findAttacks(buffer([y])), err = [], extra = []
    for (const t of out) { const e = [...at].reduce((m, a) => (Math.abs(a / rate - t) < Math.abs(m) ? t - a / rate : m), 1); if (Math.abs(e) < 0.03) err.push(Math.abs(e) * 1000); else extra.push(t) }
    const found = [...at].filter((a) => a / rate < y.length / sr && out.some((t) => Math.abs(t - a / rate) < 0.005)).length
    const good = q(err, 0.9) < 3 && found > 0.7 * at.length
    if (!good) fails++
    console.log(`${good ? 'ok  ' : 'FAIL'} ${f} x${rate}: afwijking mediaan ${q(err, 0.5).toFixed(2)} p90 ${q(err, 0.9).toFixed(2)} ms, ${found}/${at.length} op 5 ms, extra ${extra.length}, ${(ms / (y.length / sr)).toFixed(1)} ms rekenen per s geluid`)
    if (process.env.OUT && rate === +process.env.RATE) fs.writeFileSync(process.env.OUT, Buffer.from(y.buffer))
  }
}
process.exit(fails ? 1 : 0)
