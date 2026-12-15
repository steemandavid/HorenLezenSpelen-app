// Special exercises on the score (SPEC §4.11): the notennamen quiz and "zet zelf de komma's".
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const V = '/tmp/claude-1000/s/791407600311/scratchpad/v/'
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } }); const p = await ctx.newPage(); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=practice'); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('hls:commas:')) localStorage.removeItem(k) })
const open = async (id) => { await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id); await p.waitForTimeout(900) }
await p.waitForSelector('#score svg g.beatlayer')
// ---- notennamen on Carmen (the book asks it)
await open('094-melodie-van-carmen')
ok(await p.$eval('.chip[data-pop="oef"]', (c) => c.classList.contains('on')), 'Opdracht heeft een stip: het boek vraagt iets bij Carmen')
await p.click('.chip[data-pop="oef"]')
ok(/uit het boek/.test(await p.$eval('#pop-oef .exopt[data-m="names"]', (e) => e.textContent)), 'Notennamen: "uit het boek"')
await p.click('#pop-oef .exopt[data-m="names"]'); await p.waitForTimeout(800)
ok(!(await p.$eval('#exBar', (e) => e.hidden)), 'de balk van de quiz staat er')
const cur = async () => p.evaluate(() => { const g = document.querySelector('#score g.note.current'); return g && g.id })
const first = await cur()
ok(!!first, `de eerste noot licht op (${first})`)
const names = await p.$$eval('#exBar button.nm', (bs) => bs.map((b) => b.textContent))
ok(names.includes('fa♯') && names.includes('do♯') && names[0] === 'do', `keuzes: ${names.join(' ')}`)
// answer: right, wrong-then-right, wrong twice
const answerOf = async () => p.evaluate(async () => {
  const id = document.querySelector('#score g.note.current').id
  const r = await fetch('content/deel1/094-melodie-van-carmen.json').then((r) => r.json())
  const n = r.notes.find((x) => x.id === id)
  return { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' }[n.step] + ({ '-1': '♭', 0: '', 1: '♯' })[n.alter]
})
const a1 = await answerOf(); await p.click(`#exBar button.nm[data-name="${a1}"]`); await p.waitForTimeout(200)
ok(await p.$eval(`#score g#${first}`, (g) => g.classList.contains('qok')), `juist antwoord (${a1}): noot groen`)
const second = await cur(); ok(second && second !== first, 'volgende noot licht op')
const a2 = await answerOf(); const wrong = names.find((x) => x !== a2)
await p.click(`#exBar button.nm[data-name="${wrong}"]`); await p.waitForTimeout(200)
ok(await p.$eval(`#exBar button.nm[data-name="${wrong}"]`, (b) => b.classList.contains('wrong')), 'fout antwoord: knop rood')
await p.click(`#exBar button.nm[data-name="${a2}"]`); await p.waitForTimeout(200)
ok(await p.$eval(`#score g#${second}`, (g) => g.classList.contains('qlate')), 'pas bij de tweede keer juist: oranje')
const third = await cur(); const a3 = await answerOf(); const w3 = names.filter((x) => x !== a3)
await p.click(`#exBar button.nm[data-name="${w3[0]}"]`); await p.waitForTimeout(100); await p.click(`#exBar button.nm[data-name="${w3[1]}"]`); await p.waitForTimeout(300)
ok(await p.$eval(`#score g#${third}`, (g) => g.classList.contains('qbad')) && (await p.$$eval('#score .qname', (t) => t.map((x) => x.textContent))).includes(a3), `twee keer fout: rood met de naam ${a3} eronder`)
await p.waitForTimeout(1600)
ok((await cur()) !== third, 'daarna verder naar de volgende noot')
ok(await p.$$eval('#score g.verse, #score g.fing, #score g.note.special', (v) => v.length === 0), 'geen notennamen, vingerzettingen of kleuren tijdens de quiz')
await p.screenshot({ path: V + 'ex-names.png' })
// run to the end
for (let i = 0; i < 200; i++) { const n = await cur(); if (!n) break; const a = await answerOf(); await p.click(`#exBar button.nm[data-name="${a}"]`); await p.waitForTimeout(30) }
ok(/Klaar!/.test(await p.textContent('#exBar .shint')), `einde: ${await p.textContent('#exBar .shint')}`)
await p.click('#exBar button[data-act="mix"]'); await p.waitForTimeout(400)
ok(!!(await cur()), 'door elkaar: opnieuw met een noot')
await p.click('#exBar button[data-act="done"]'); await p.waitForTimeout(600)
ok(await p.$eval('#exBar', (e) => e.hidden) && !(await cur()), 'Klaar: de quiz stopt')
// ---- komma's on Het mannetje met de posthoorn (the book asks it, no commas printed)
await open('p44-2-het-mannetje-met-de-posthoorn')
await p.click('.chip[data-pop="oef"]'); await p.click('#pop-oef .exopt[data-m="commas"]'); await p.waitForTimeout(800)
const tapAfter = async (k) => {
  const r = await p.evaluate((k) => { const g = [...document.querySelectorAll('#score g.note')][k]; const r = (g.querySelector('g.notehead') || g).getBoundingClientRect(); return { x: r.right + 4, y: r.top + r.height / 2, id: g.id } }, k)
  await p.mouse.click(r.x, r.y); await p.waitForTimeout(250); return r.id
}
const t1 = await tapAfter(3), t2 = await tapAfter(10)
ok(await p.$$eval('#score .comma.mine', (c) => c.length) === 2, `twee komma's gezet (na ${t1} en ${t2})`)
await tapAfter(10)
ok(await p.$$eval('#score .comma.mine', (c) => c.length) === 1, 'nog eens tikken haalt de komma weg')
const stored = await p.evaluate(() => localStorage.getItem('hls:commas:p44-2-het-mannetje-met-de-posthoorn'))
ok(stored && JSON.parse(stored).length === 1, 'bewaard (en gesynchroniseerd)')
await tapAfter(14)
await p.click('#exBar button[data-act="compare"]'); await p.waitForTimeout(400)
const cls = await p.$$eval('#score .comma', (c) => c.map((x) => x.getAttribute('class').split(' ').pop()))
ok(cls.includes('ref') && /voorstel van de app/.test(await p.textContent('#exBar .shint')), `vergelijken met het voorstel: ${cls.join(',')}`)
await p.screenshot({ path: V + 'ex-commas.png' })
await p.click('#exBar button[data-act="done"]'); await p.waitForTimeout(500)
// ---- a piece with commas in the book: they are hidden and are the answer
await open('083-hittegolf')
const breaths = await p.$$eval('#score g.breath', (g) => g.filter((x) => getComputedStyle(x).display !== 'none').length)
await p.click('.chip[data-pop="oef"]'); await p.click('#pop-oef .exopt[data-m="commas"]'); await p.waitForTimeout(800)
ok(breaths > 0 && await p.$$eval('#score g.breath', (g) => g.every((x) => getComputedStyle(x).display === 'none')), `de ${breaths} komma's van het boek zijn verborgen`)
await p.click('#exBar button[data-act="compare"]'); await p.waitForTimeout(300)
ok(/het boek/.test(await p.textContent('#exBar .shint')) && await p.$$eval('#score .comma.ref', (c) => c.length) === breaths, 'vergelijken met de komma\'s van het boek')
await p.click('#exBar button[data-act="done"]'); await p.waitForTimeout(500)
ok(await p.$$eval('#score g.breath', (g) => g.every((x) => getComputedStyle(x).display !== 'none')), 'na Klaar staan de komma\'s van het boek er weer')
// a quiz stops when another piece opens
await p.click('.chip[data-pop="oef"]'); await p.click('#pop-oef .exopt[data-m="names"]'); await p.waitForTimeout(500)
await open('095-melodie-van-de-taiga')
ok(await p.$eval('#exBar', (e) => e.hidden), 'een ander stuk openen stopt de opdracht')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
