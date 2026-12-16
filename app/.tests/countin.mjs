// Count-in of 1 or 2 bars, settable (SPEC §4.4): "Zoals het boek" stays the default; with the book track the
// recording counts in from the start, before a phrase the app plays 1 or 2 bars of the recording first.
import { chromium } from 'playwright'
const B = 'http://localhost:5180/'
let fails = 0
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++ }
const br = await chromium.launch()
const page = await br.newPage({ viewport: { width: 1280, height: 800 } })
const errs = []; page.on('pageerror', (e) => errs.push(e.message))
const setSource = async (v) => {
  await page.$eval('#srcTrack', (e, v) => e.checked !== v && e.click(), v === 'track' || v === 'both')
  await page.$eval('#srcSynth', (e, v) => e.checked !== v && e.click(), v === 'synth' || v === 'both')
}
const state = () => page.evaluate(() => ({
  where: document.querySelector('#where').textContent,
  lit: [...document.querySelectorAll('#score g.beatlayer .bt.cur')].map((e) => e.parentElement.dataset.m),
  count: document.querySelector('#count').hidden ? null : document.querySelectorAll('#count .c').length,
}))
const sample = async (ms) => { const seen = []; const until = Date.now() + ms; while (Date.now() < until) seen.push(await state()); return seen }
const bars = async (v) => { await page.click('.chip[data-pop="metro"]').catch(() => {}); await page.click(`#countBars button[data-v="${v}"]`); await page.keyboard.press('Escape') }

await page.goto(B + '?view=practice'); await page.waitForSelector('#score svg')
await page.evaluate(() => localStorage.removeItem('hls:settings'))
await page.reload(); await page.waitForSelector('#score svg')
await page.selectOption('#piece', '094-melodie-van-carmen'); await page.waitForSelector('#score svg g.beatlayer'); await page.waitForTimeout(300)
ok(await page.$eval('#countBars button[data-v="0"]', (b) => b.classList.contains('on')), 'standaard: zoals het boek')
await setSource('synth')
await page.$eval('#countIn', (e) => e.checked || e.click())
const counted = async () => { await page.click('#play'); const s = await sample(1500); await page.click('#play'); return Math.max(0, ...s.map((x) => x.count ?? 0)) }
const book = await counted()
ok(book === 6, `zoals het boek (Carmen, zonder track): ${book} tellen`)
await bars(1)
const one = await counted()
ok(one === 6, `1 maat (4/4 met opmaat van 2 tellen: 4 + 2): ${one}`)
await bars(2)
const two = await counted()
ok(two === 10, `2 maten: ${two}`)
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('hls:settings')).opts.countInBars) === 2, 'keuze bewaard')
// with the track, from the start: always the recording
await setSource('track')
await page.click('#play'); const ts = await sample(1500); await page.click('#play')
ok(Math.max(0, ...ts.map((x) => x.count ?? 0)) === 6, 'boek-track vanaf het begin: het aftellen van de opname')
// a phrase with the track: two measures of the recording before it, lit on the score
const piece = await page.evaluate(() => fetch('content/deel1/094-melodie-van-carmen.json').then((r) => r.json()))
const boxK = (n, from = 0) => page.evaluate(([n, from]) => [...document.querySelectorAll('#strip .box')].find((b) => b.textContent === String(n) && Number(b.dataset.k) >= from)?.dataset.k, [n, from])
const k5 = await boxK(5); await page.click(`#strip .box[data-k="${k5}"]`); await page.click(`#strip .box[data-k="${await boxK(7, Number(k5))}"]`)
await page.waitForTimeout(200)
await page.$eval('#countIn', (e) => e.checked || e.click())
await page.click('#play'); const ph = await sample(7000); await page.click('#play')
const lead = new Set(ph.filter((s) => s.where === 'Aftellen…').flatMap((s) => s.lit))
const want = [piece.playOrder[Number(k5) - 2], piece.playOrder[Number(k5) - 1]].map(String)
ok(want.every((m) => lead.has(m)), `zin met boek-track: 2 maten aftellen (${[...lead].join(',')}; verwacht ${want.join(',')})`)
await bars(1)
await page.click('#play'); const ph1 = await sample(5000); await page.click('#play')
const lead1 = new Set(ph1.filter((s) => s.where === 'Aftellen…').flatMap((s) => s.lit))
ok(lead1.size === 1 && lead1.has(want[1]), `1 maat: enkel de maat ervoor (${[...lead1].join(',')})`)
// a phrase counts in first (time to get to the trumpet, wish of David 2026-12-16), the repeats do not
await bars(0)
for (const src of ['synth', 'track']) {
  await setSource(src)
  const k2 = await boxK(2); await page.click(`#strip .box[data-k="${k2}"]`); await page.click(`#strip .box[data-k="${await boxK(3, Number(k2))}"]`)
  await page.waitForTimeout(200)
  ok(await page.isChecked('#countIn'), `${src}: zin gekozen, aftellen blijft aan`)
  await page.click('#play'); const seq = await sample(src === 'track' ? 16000 : 14000); await page.click('#play')
  const runs = [] // the labels shown, in order, without repeats in a row
  for (const s of seq) if (s.where && runs[runs.length - 1] !== s.where) runs.push(s.where)
  const first = runs.find((r) => r !== 'Aftellen…')
  ok(runs[0] === 'Aftellen…', `${src}: de zin begint met aftellen (${runs.join(' > ')})`)
  ok(runs.filter((r) => r === first).length >= 2, `${src}: de zin herhaalt (${runs.join(' > ')})`)
  ok(runs.filter((r) => r === 'Aftellen…').length === 1, `${src}: de herhaling telt niet opnieuw af`)
}
// a phrase from measure 1, right after the pickup: 2 bars of count-in all the same (from the recording's count-in)
{
  const tm = (await page.evaluate(() => fetch('content/deel1/094-melodie-van-carmen.json').then((r) => r.json()))).audio.timemap
  await bars(2)
  for (const src of ['track', 'synth']) {
    await setSource(src)
    const k1 = await boxK(1); await page.click(`#strip .box[data-k="${k1}"]`); await page.click(`#strip .box[data-k="${await boxK(2, Number(k1))}"]`)
    await page.waitForTimeout(200)
    await page.click('#play')
    const t0 = Date.now(); let tFirst = null, maxCount = 0
    while (Date.now() - t0 < 9000) { const st = await state(); maxCount = Math.max(maxCount, st.count ?? 0); if (st.where && st.where !== 'Aftellen…') { tFirst = Date.now() - t0; break } }
    await page.click('#play')
    const want = 8 * tm.beatPeriod * 1000
    ok(tFirst !== null && tFirst > want * 0.85, `${src}: zin vanaf maat 1 met 2 maten aftellen: ${tFirst} ms tot maat 1 (2 maten = ${Math.round(want)} ms)`)
    ok(maxCount >= 6, `${src}: de kop telt mee (${maxCount} tellen)`)
  }
  await bars(0)
}
ok(!errs.length, errs.join('; ') || 'geen paginafouten')
await br.close(); process.exit(fails ? 1 : 0)
