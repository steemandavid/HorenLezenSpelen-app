// The demo (SPEC §4.15) against `VITE_DEMO=1 npx vite preview --port 4174` after tools/build_demo.sh:
// only the example piece, nothing of the book, no sync, storage apart from the real app.
import { chromium } from 'playwright'
const URL = process.env.DEMO_URL || 'http://localhost:4174/'
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } }); const p = await ctx.newPage(); const logs = [], reqs = []
p.on('pageerror', (e) => logs.push(e.message)); p.on('request', (r) => reqs.push(r.url()))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
// a real app's data on this origin must stay untouched
await p.goto(URL + 'welkom.html')
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('hls:settings', '{"echt":1}'); localStorage.setItem('hls:last', 'echt-stuk') })
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
ok(await p.$eval('#demoBadge', (e) => !e.hidden && /inloggen/.test(e.textContent)), 'Demo-merk met inloggen in de kop')
ok(await p.$eval('#syncDot', (e) => e.hidden), 'geen sync-bolletje')
const opts = await p.$$eval('#piece option', (os) => os.map((o) => o.textContent))
ok(opts.length === 1 && /Zonnige wandeling/.test(opts[0]), `één stuk: ${opts.join(' | ')}`)
const r = await p.evaluate(() => ({
  slurs: document.querySelectorAll('#score g.slur').length, ties: document.querySelectorAll('#score g.tie').length,
  endings: [...document.querySelectorAll('#score g.ending')].map((e) => e.textContent.trim()),
  texts: [...document.querySelectorAll('#score g.dir, #score g.dynam')].map((e) => e.textContent.trim()).filter(Boolean),
  segno: document.querySelectorAll('#score g.repeatMark, #score g.segno').length,
  stacc: document.querySelectorAll('#score g.artic').length, fermata: document.querySelectorAll('#score g.fermata').length,
}))
ok(r.slurs >= 5 && r.ties >= 2, `legatobogen (${r.slurs}) en overbindingen (${r.ties})`)
ok(r.endings.length === 2, `1ste en 2de volta (${r.endings.join(', ')})`)
ok(['D.S. al Coda', 'Coda', 'solo'].every((t) => r.texts.some((x) => x.includes(t))) && r.segno >= 1, `segno, D.S. al Coda, Coda, solo: ${r.texts.join(' | ')}`)
ok(r.stacc >= 4 && r.fermata === 1, `staccato/accenten (${r.stacc}) en fermate`)
ok(!(await p.$eval('#soloChip', (e) => e.hidden)), 'solo-editor beschikbaar')
await p.click('.chip[data-pop="weerg"]'); await p.$eval('#lUnroll', (e) => e.checked || e.click()); await p.keyboard.press('Escape'); await p.waitForTimeout(800)
ok((await p.$$('#score g.measure')).length === 23, 'uitgeklapt: 23 maten in speelvolgorde')
await p.$eval('#lUnroll', (e) => e.checked && e.click()); await p.waitForTimeout(600)
// play with the trumpet sound (there is no track in the demo)
ok(await p.$eval('#srcTrack', (e) => e.disabled), 'geen boek-track')
await p.click('#play'); await p.waitForTimeout(7000)
ok(!!(await p.$('#score g.note.current')), 'afspelen met de trompetklank')
await p.click('#play')
// the other tabs
await p.click('.tabs button[data-view="lesson"]'); await p.waitForTimeout(800)
ok(/D\.S\. al Coda/.test(await p.textContent('#view-lesson')), 'tab Les: woordenlijst van de demo-les')
await p.click('.tabs button[data-view="today"]'); await p.waitForTimeout(500)
ok(await p.$eval('#view-today', (e) => e.textContent.length > 20), 'tab Vandaag werkt')
const st = await p.evaluate(() => {
  const real = Object.getPrototypeOf(window).constructor.prototype // not needed: read the raw keys through the shim's prefix
  return null
})
await p.goto(URL + 'welkom.html')
const keys = await p.evaluate(() => Object.keys(window.localStorage))
ok(keys.every((k) => k.startsWith('hlsdemo|') || k === 'hls:settings' || k === 'hls:last'), `de demo schrijft enkel eigen sleutels (${keys.filter((k) => !k.startsWith('hlsdemo|')).join(', ')})`)
ok(await p.evaluate(() => localStorage.getItem('hls:settings') === '{"echt":1}' && localStorage.getItem('hls:last') === 'echt-stuk'), 'de gegevens van de echte app zijn ongewijzigd')
ok(!reqs.some((u) => /deel1|sync\.php|audio\//.test(u)), 'geen verzoek naar het boek, de sync of audio')
ok(await p.$eval('a.demo', (a) => a.getAttribute('href') === '/trompet/demo/') && await p.$eval('a.login', (a) => a.getAttribute('href') === '/trompet/'), 'welkomstpagina: Inloggen en Demo bekijken')
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/demo.png' })
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
