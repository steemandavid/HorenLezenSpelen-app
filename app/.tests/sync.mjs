// Sync between two devices (SPEC §4.13), locally: build the app, then
//   HLS_DEV_USER=test php -S localhost:8095 -t dist   and   node .tests/sync.mjs
// Both "devices" start with data from before syncing existed; nothing of it may get lost.
import { chromium } from 'playwright'
const URL = 'http://localhost:8095/?view=practice'
const b = await chromium.launch(); const logs = []
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const C = '094-melodie-van-carmen'
const seed = (data) => (d) => { if (!localStorage.getItem('seeded')) { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); localStorage.setItem('seeded', '1') } }
async function device(data) {
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } })
  await ctx.addInitScript(seed(data), data)
  const p = await ctx.newPage(); p.on('pageerror', (e) => logs.push(e.message))
  return p
}
const synced = (p) => p.waitForFunction(() => document.querySelector('#syncDot')?.className === 'sync-ok', null, { timeout: 15000 })
const ls = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k)
const statsCount = (p, id) => p.evaluate((id) => Object.keys(localStorage).filter((k) => k.startsWith('hls:stats:')).reduce((a, k) => a + (JSON.parse(localStorage.getItem(k))[id]?.count ?? 0), 0), id)

const A = await device({
  [`hls:${C}`]: { custom: [{ start: 2, end: 4, label: 'maat 2–4', measures: [], custom: true }], progress: { all: { count: 5, best: 0.8 } }, marks: [60], status: 1, plays: [{ t: 0.7, r: false }] },
  'hls:settings': { opts: { tempo: 0.7, source: 'synth' }, layers: { names: true } }, 'hls:last': C,
})
await A.goto(URL); await A.waitForSelector('#score svg g.beatlayer'); await synced(A); await A.waitForTimeout(3000)
const B = await device({
  [`hls:${C}`]: { custom: [{ start: 5, end: 7, label: 'maat 5–7', measures: [], custom: true }], progress: { all: { count: 3 } }, marks: [62], status: 2 },
  'hls:last': '095-melodie-van-de-taiga',
})
await B.goto(URL); await B.waitForSelector('#score svg g.beatlayer'); await synced(B); await B.waitForTimeout(3000)
const pb = await ls(B, `hls:${C}`)
ok(pb.custom.length === 2 && pb.marks.sort().join() === '60,62' && pb.status === 2, `toestel B: zinnen en markeringen van beide toestellen, hoogste status (${pb.custom.length} zinnen, ${pb.marks}, status ${pb.status})`)
ok((await statsCount(B, C)) === 8, `toestel B: "× geoefend" van beide toestellen opgeteld (5 + 3 = ${await statsCount(B, C)})`)
ok((await B.textContent('#pickTitle')).includes('Carmen'), 'toestel B opent het laatst geopende stuk van toestel A')
await A.reload(); await A.waitForSelector('#score svg g.beatlayer'); await synced(A)
const pa = await ls(A, `hls:${C}`)
ok(pa.custom.length === 2 && pa.marks.length === 2, 'toestel A krijgt de zinnen en markeringen van toestel B')
ok((await statsCount(A, C)) === 8, 'toestel A: tellingen van beide toestellen')
// a change on A reaches B: playing speed of the piece and a layer setting
await A.click('#tempoUp'); await A.click('#tempoUp')
const tA = await A.textContent('#tempoVal')
await A.click('.chip[data-pop="lagen"]'); await A.$eval('#lBeats', (e) => e.checked && e.click()); await A.keyboard.press('Escape')
await A.waitForTimeout(3500)
await B.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))) // B comes back to the app
await B.waitForTimeout(2500)
ok((await B.textContent('#tempoVal')) === tA, `speelsnelheid van toestel A staat meteen op toestel B (${tA})`)
ok(!(await B.isChecked('#lBeats')), 'laag Tellen uit op A, ook uit op B')
// statistics in the status popover
await A.click('#statusBtn'); await A.waitForTimeout(200)
const st = await A.textContent('#pop-status .stats')
ok(/oefentijd/.test(st) && /8×/.test(st), `statistieken tonen oefentijd en 8× geoefend (${st.replace(/\s+/g, ' ')})`)
// offline: changes wait and go up later
await A.context().setOffline(true)
await A.keyboard.press('Escape'); await A.click('#tempoDown'); await A.waitForTimeout(2500)
ok((await A.getAttribute('#syncDot', 'class')) === 'sync-offline', 'zonder verbinding: grijze stip, de app werkt gewoon verder')
await A.context().setOffline(false); await A.evaluate(() => window.dispatchEvent(new Event('online'))); await synced(A); await A.waitForTimeout(1500)
const tA2 = await A.textContent('#tempoVal')
await B.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await B.waitForTimeout(2500)
ok((await B.textContent('#tempoVal')) === tA2, `na de verbinding komt de wijziging van A toch op B (${tA2})`)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails) process.exit(1)
