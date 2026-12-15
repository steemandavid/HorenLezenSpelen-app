// Offline test against `vite preview` (localhost:4173): plan a week, cache everything, go offline, reload, play track.
import { chromium } from 'playwright'
const base = process.env.BASE || 'http://localhost:4173/'
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await ctx.newPage()
const logs = []
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message))
await page.goto(base + '?today=2026-12-17&view=today')
await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 }).catch(() => {})
await page.reload() // now controlled by the service worker
await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 })
await page.waitForSelector('#hwGo'); await page.click('#hwGo'); await page.waitForSelector('#offline')
await page.click('#offline')
await page.waitForFunction(() => document.querySelector('#offlineMsg')?.textContent?.startsWith('Klaar'), null, { timeout: 60000 })
console.log('offline msg:', await page.textContent('#offlineMsg'))
await ctx.setOffline(true)
await page.goto(base + '?view=practice')
await page.waitForSelector('#score svg', { timeout: 20000 })
await page.selectOption('#piece', '095-melodie-van-de-taiga'); await page.waitForTimeout(500)
await page.$eval('#srcTrack', (e) => e.checked || e.click()); await page.$eval('#srcSynth', (e) => e.checked && e.click())
await page.click('#strip .box[data-k="12"]'); await page.click('#strip .box[data-k="15"]') // a phrase in the middle: needs a Range request
await page.click('#play'); await page.waitForTimeout(4000)
console.log('offline playing:', await page.textContent('#where'), await page.$$eval('g.note.current', (e) => e.map((x) => x.id).join(',')))
await page.click('#play')
console.log(logs.join('\n') || 'geen fouten')
await browser.close()
