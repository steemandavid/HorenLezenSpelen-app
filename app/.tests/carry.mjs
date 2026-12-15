// Week planner carry-over by status (SPEC §4.12): pieces of last week that are not yet "gekend"
// come back the next week, with a task that fits their status. Against the dev server.
import { chromium } from 'playwright'
const b = await chromium.launch(); const logs = []
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const U = (d) => `http://localhost:5180/?today=${d}&view=today`
await p.goto(U('2026-12-17')); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('hls:')) localStorage.removeItem(k) })
await p.goto(U('2026-12-17')); await p.waitForSelector('#hwLes')
await p.selectOption('#hwLes', '16'); await p.waitForTimeout(300)
await p.click('#hwGo'); await p.waitForSelector('.week', { state: 'attached' })
const week1 = await p.evaluate(() => JSON.parse(localStorage.getItem('hls:week')).pieces)
ok(week1.length >= 3, `week 1: les 16 met ${week1.length} stukken`)
// statuses as set in the practice screen: one known, one learning, one almost ready, the rest new
const st = { [week1[0]]: 4, [week1[1]]: 2, [week1[2]]: 3 }
await p.evaluate((st) => { for (const [id, s] of Object.entries(st)) localStorage.setItem(`hls:${id}`, JSON.stringify({ custom: [], progress: {}, marks: [], status: s })) }, st)
await p.goto(U('2026-12-24')); await p.waitForSelector('#view-today')
if (!(await p.$('#hwGo'))) { await p.click('#newWeek2'); await p.waitForSelector('#hwGo') }
const form = await p.textContent('#view-today form')
ok(/Komt terug van vorige week/.test(form) && /Aanleren/.test(form) && !/Gekend/.test(form), 'formulier: de stukken die terugkomen, met hun status (het gekende stuk niet)')
ok((await p.inputValue('#hwLes')) === '17', 'week 2: les 17 voorgesteld')
await p.click('#hwGo'); await p.waitForSelector('.week', { state: 'attached' })
const plan = await p.evaluate(() => JSON.parse(localStorage.getItem('hls:week')))
const her = plan.days.flatMap((d) => d.tasks).filter((t) => t.kind === 'herhaling')
const of = (id) => her.find((t) => t.pieceId === id)
console.log(her.map((t) => `  ${t.title} · ${t.minutes} min · tempo ${t.preset.tempo}${t.preset.rhythm ? ' · ritme' : ''}`).join('\n'))
ok(!of(week1[0]), 'gekend stuk komt niet terug')
ok(of(week1[1])?.preset.tempo === 0.75 && /traag/.test(of(week1[1]).title), 'Aanleren: traag (75%)')
ok(of(week1[2])?.preset.tempo === 1 && /op tempo/.test(of(week1[2]).title), 'Bijna klaar: op vol tempo')
ok(week1.slice(3).every((id) => of(id)?.preset.rhythm === true), 'Nieuw: het ritme')
ok(her.length === week1.length - 1, `${her.length} herhalingen (alle stukken behalve het gekende)`)
ok(!JSON.stringify(plan).match(/Gelukt|kleur/), 'geen teksten meer over Gelukt of kleuren')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails) process.exit(1)
