// Simulates a week of the planner: homework on Thursday, Friday done, weekend skipped, Monday opened.
import { chromium } from 'playwright'
const out = process.env.OUT || '/tmp'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const logs = []
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message))
const U = (d) => `http://localhost:5180/?today=${d}&view=today`
await page.goto(U('2026-12-17')); await page.waitForSelector('#hwGo'); await page.click('#hwGo'); await page.waitForSelector('.week')
await page.goto(U('2026-12-18')); await page.waitForSelector('#view-today .task')
for (let i = 0; i < 10; i++) {
  const c = await page.$('#view-today input[data-done]:not(:checked)')
  if (!c) break
  await c.click({ force: true }).catch(() => {}); await page.waitForTimeout(200)
}
await page.goto(U('2026-12-21')); await page.waitForSelector('#view-today .task')
const plan = await page.evaluate(() => JSON.parse(localStorage.getItem('hls:week')))
for (const d of plan.days) console.log(d.date, d.tasks.reduce((s, t) => s + t.minutes, 0) + 'min', d.tasks.map((t) => `${t.kind}${t.moved ? '*' : ''}${t.done ? '✓' : ''}`).join(' '))
console.log('skipped', plan.skipped)
await page.screenshot({ path: `${out}/26-monday.png`, fullPage: true })
console.log(logs.join('\n') || 'geen fouten')
await browser.close()
