// Week planner: echo exercises and the book's exercises (notennamen, komma's) as tasks (wish of David, 2026-12-16).
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?today=2026-12-17&view=today'); await p.waitForSelector('#hwGo')
await p.selectOption('#hwLes', '17'); await p.waitForTimeout(300)
ok(await p.$('.pieces input[data-echo="86"]:checked') !== null, 'formulier: echo-oefening (track 86) aangevinkt')
await p.click('#hwGo'); await p.waitForTimeout(800)
const plan = await p.evaluate(() => JSON.parse(localStorage.getItem('hls:week') || 'null'))
const tasks = plan.days.flatMap((d) => d.tasks.map((t) => ({ ...t, date: d.date })))
const echo = tasks.find((t) => t.kind === 'echo')
ok(echo && echo.echoTrack === 86 && echo.date >= '2026-12-19', `echotaak op ${echo?.date}`)
const op = tasks.filter((t) => t.kind === 'opdracht')
ok(op.length === 1 && op[0].exercise === 'commas' && op[0].pieceId.startsWith('p44-2'), `opdracht: ${op.map((t) => t.title).join(', ')}`)
// start the echo task on its day
await p.goto(URL + `?today=${echo.date}&view=today`); await p.waitForSelector('#view-today .task')
await p.click(`[data-start="${echo.id}"]`); await p.waitForTimeout(800)
ok(await p.$eval('#echoPane', (e) => getComputedStyle(e).display !== 'none') && /86/.test(await p.textContent('#pickLes')) && !(await p.$eval('#taskBar', (e) => e.hidden)), 'Start: echo-oefening met de taakbalk')
await p.click('#taskDone'); await p.waitForTimeout(500)
ok(await p.$eval(`[data-done="${echo.id}"]`, (c) => c.checked), 'Taak klaar: afgevinkt')
await p.goto(URL + `?today=${op[0].date}&view=today`); await p.waitForSelector('#view-today .task')
await p.click(`[data-start="${op[0].id}"]`); await p.waitForTimeout(1500)
ok(!(await p.$eval('#exBar', (e) => e.hidden)) && await p.evaluate(() => document.body.classList.contains('exercising')) && await p.$eval('#score', (e) => e.classList.contains('ex-commas')), "Start: komma's zetten staat aan")
ok(await p.$eval('#echoPane', (e) => getComputedStyle(e).display === 'none'), 'geen echo meer zichtbaar')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
