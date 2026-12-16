// The lesson date of the week planner (question of David, 2026-12-16): the date of the lesson just had, not of the
// next one. A date in the future is refused; a plan that starts in the future can be moved to the right date.
import { chromium } from 'playwright'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const logs = []; page.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const U = (d) => `http://localhost:5180/?today=${d}&view=today`
await page.goto(U('2026-12-16')); await page.evaluate(() => { localStorage.removeItem('hls:week'); localStorage.removeItem('hls:weeks') })
await page.goto(U('2026-12-16')); await page.waitForSelector('#hwGo')
ok(await page.$eval('#hwDate', (e) => e.value) === '2026-12-10', 'woensdag 16/12: voorgesteld de les van donderdag 10/12')
await page.fill('#hwDate', '2026-12-17'); await page.click('#hwGo'); await page.waitForTimeout(300)
ok(/toekomst/.test(await page.$eval('#hwErr', (e) => e.textContent)) && !(await page.$('.week')), 'datum van de volgende les: geweigerd, met uitleg')
// an older plan with the next lesson's date (as before this check): the warning and moving the week
await page.goto(U('2026-12-17')); await page.waitForSelector('#hwGo'); await page.click('#hwGo'); await page.waitForSelector('.week')
await page.goto(U('2026-12-16')); await page.waitForSelector('.week')
ok(!!(await page.$('#fixGo')), 'les in de toekomst: waarschuwing met knop om de week te verplaatsen')
ok(await page.$eval('#fixDate', (e) => e.value) === '2026-12-10', 'voorgesteld: donderdag 10/12')
await page.click('#fixGo'); await page.waitForTimeout(300)
const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('hls:week')))
ok(plan.lessonDate === '2026-12-10' && plan.days[0].date === '2026-12-11' && plan.days[5].date === '2026-12-16', `week verplaatst: ${plan.days[0].date} tot ${plan.days[5].date}`)
const h3 = await page.$eval('#view-today h3', (e) => e.textContent)
ok(/^Vandaag \(woensdag 16\/12\)/.test(h3) && !(await page.$('#fixGo')), `vandaag is woensdag 16/12: ${h3}`)
ok(!plan.days.some((d) => d.tasks.some((t) => t.moved)), 'de dagen vóór het verplaatsen tellen niet als gemist (niets ingehaald op vandaag)')
ok(await page.$eval('#view-today .day.today h4', (e) => e.textContent) === 'woensdag 16/12', 'De week: woensdag 16/12 is vandaag')
// a lesson on another weekday: the next form suggests that weekday
await page.evaluate(() => localStorage.removeItem('hls:week'))
await page.goto(U('2026-12-16')); await page.waitForSelector('#hwGo')
await page.fill('#hwDate', '2026-12-15'); await page.click('#hwGo'); await page.waitForSelector('.week')
const p2 = await page.evaluate(() => JSON.parse(localStorage.getItem('hls:week')))
ok(p2.days[0].date === '2026-12-16' && p2.days[5].date === '2026-12-21', `les op dinsdag 15/12: week van woensdag 16/12 tot maandag 21/12`)
await page.goto(U('2026-12-22')); await page.waitForSelector('#hwGo')
ok(await page.$eval('#hwDate', (e) => e.value) === '2026-12-22', 'volgende week: dinsdag voorgesteld')
await page.evaluate(() => { localStorage.removeItem('hls:week'); localStorage.removeItem('hls:weeks') })
ok(!logs.length, logs.join('; ') || 'geen paginafouten')
await browser.close(); process.exit(fails ? 1 : 0)
