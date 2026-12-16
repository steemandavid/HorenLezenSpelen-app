// Choice of the trumpet sound (wish of David, 2026-12-16): A generated, B/C/D recordings, loaded only when chosen.
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
const got = []
p.on('request', (r) => { if (r.url().includes('/klank/')) got.push(r.url()) })
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
// count what the player starts: oscillators (generated) and buffer sources (recordings)
await p.addInitScript(() => {
  window.__n = { osc: 0, buf: 0 }
  const o = AudioContext.prototype.createOscillator, s = AudioContext.prototype.createBufferSource
  AudioContext.prototype.createOscillator = function () { window.__n.osc++; return o.call(this) }
  AudioContext.prototype.createBufferSource = function () { window.__n.buf++; return s.call(this) }
})
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate(() => { const s = document.querySelector('#piece'); s.value = 'p44-1-tussen-de-wolga-en-de-lena'; s.dispatchEvent(new Event('change')) }); await p.waitForTimeout(1000)
await p.mouse.click(5, 300); await p.waitForTimeout(500)
ok(got.length === 0, 'met klank A wordt niets extra geladen')
await p.click('.chip[data-pop="metro"]')
const labels = await p.$$eval('#voiceSel button', (bs) => bs.map((x) => x.textContent))
ok(labels.length === 4 && labels[0].startsWith('A'), `vier klanken: ${labels.join(', ')}`)
await p.click('#voiceSel button[data-v="MusyngKite"]')
await p.waitForFunction(() => /Klaar/.test(document.querySelector('#voiceMsg').textContent), null, { timeout: 20000 })
ok(got.length === 31 && got.every((u) => u.includes('/klank/MusyngKite/')), `C gekozen: ${got.length} opnames geladen`)
await p.keyboard.press('Escape')
const settings = await p.evaluate(() => JSON.parse(localStorage.getItem('hls:settings')).opts.voice)
ok(settings === 'MusyngKite', 'de keuze wordt bewaard (en gesynchroniseerd)')
// play with the book-track off and the trumpet on
await p.$eval('#srcTrack', (e) => e.checked && e.click()); await p.$eval('#srcSynth', (e) => e.checked || e.click()); await p.$eval('#countIn', (e) => e.checked && e.click())
await p.evaluate(() => { window.__n = { osc: 0, buf: 0 } })
await p.click('#play'); await p.waitForTimeout(5000); await p.click('#play')
const n = await p.evaluate(() => window.__n)
ok(n.buf >= 4, `afspelen gebruikt de opnames (${n.buf} noten uit opnames, ${n.osc} oscillatoren voor tikken)`)
// back to A
await p.click('.chip[data-pop="metro"]'); await p.click('#voiceSel button[data-v="synth"]'); await p.keyboard.press('Escape')
await p.evaluate(() => { window.__n = { osc: 0, buf: 0 } })
await p.click('#play'); await p.waitForTimeout(4000); await p.click('#play')
const n2 = await p.evaluate(() => window.__n)
ok(n2.buf === 0 && n2.osc >= 8, `klank A: weer gegenereerd (${n2.osc} oscillatoren)`)
// tab Les: a tapped note of the fingering chart sounds in the chosen sound, also right after loading (nothing played yet)
await p.click('.chip[data-pop="metro"]'); await p.click('#voiceSel button[data-v="FatBoy"]'); await p.keyboard.press('Escape')
await p.goto(URL + '?view=lesson'); await p.waitForSelector('#view-lesson [data-midi]')
await p.evaluate(() => { window.__n = { osc: 0, buf: 0 } })
await p.click('#view-lesson [data-midi]'); await p.waitForTimeout(3000)
const n3 = await p.evaluate(() => window.__n)
ok(n3.buf === 1 && n3.osc === 0, `tab Les, klank D: de getikte noot komt uit de opname (${n3.buf} opname, ${n3.osc} oscillatoren)`)
await p.click('#helpBtn').catch(() => {}); await p.keyboard.press('Escape')
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg')
await p.click('.chip[data-pop="metro"]'); await p.click('#voiceSel button[data-v="synth"]'); await p.keyboard.press('Escape')
await p.goto(URL + '?view=lesson'); await p.waitForSelector('#view-lesson [data-midi]')
await p.evaluate(() => { window.__n = { osc: 0, buf: 0 } })
await p.click('#view-lesson [data-midi]'); await p.waitForTimeout(500)
const n4 = await p.evaluate(() => window.__n)
ok(n4.buf === 0 && n4.osc >= 1, `tab Les, klank A: gegenereerd (${n4.osc} oscillatoren)`)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
