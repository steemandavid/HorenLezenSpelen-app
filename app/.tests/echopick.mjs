// Echo exercises in the piece list, in the order of the book (wish of David, 2026-12-16).
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const V = '/tmp/claude-1000/s/791407600311/scratchpad/v/'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
const lastBefore = await p.evaluate(() => localStorage.getItem('hls:last'))
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`)
const order = await p.$$eval('#qResults > *', (els) => els.map((e) => e.classList.contains('grp') ? '#Les ' + e.id.slice(5) : e.dataset.id))
const l17 = order.slice(order.indexOf('#Les 17'), order.indexOf('#Les 18') >= 0 ? order.indexOf('#Les 18') : order.indexOf('#Les 19'))
ok(l17.join(' ') === '#Les 17 p44-1-tussen-de-wolga-en-de-lena p44-2-het-mannetje-met-de-posthoorn echo-86 087-cafe-cappuccino', `les 17 in boekvolgorde: ${l17.join(' ')}`)
const i19 = order.indexOf('#Les 19')
ok(order.indexOf('echo-93') > i19 && order.indexOf('echo-93') < order.indexOf('094-melodie-van-carmen'), `les 19: echo voor Carmen (${order.slice(i19, i19 + 3).join(' ')})`)
await p.click('#qResults [data-id="echo-86"]'); await p.waitForTimeout(500)
ok(await p.$eval('#echoPane', (e) => getComputedStyle(e).display !== 'none') && /86/.test(await p.textContent('#pickLes')), 'echo-oefening getoond in het oefenscherm')
ok(await p.$eval('#score', (e) => e.classList.contains('hidenotes') && getComputedStyle(e).display !== 'none') && await p.$eval('#controls .groups', (e) => getComputedStyle(e).display !== 'none'), 'partituur met verborgen noten, alle groepjes')
ok((await p.textContent('#pickTitle')) === 'Echo-oefening' && await p.$eval('#statusBtn', (e) => getComputedStyle(e).display === 'none'), 'titel in de kiezer, geen status')
await p.click('#echoPane .eq[data-q="time"] button[data-v="3/4"]')
ok(/Juist/.test(await p.textContent('#echoPane .eq[data-q="time"] .res')), 'antwoord nakijken werkt')
await p.screenshot({ path: V + 'echopick.png' })
await p.reload(); await p.waitForTimeout(2500)
ok(await p.$eval('#echoPane', (e) => getComputedStyle(e).display !== 'none'), 'na herladen: weer de echo-oefening')
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`); await p.click('#qResults [data-id="087-cafe-cappuccino"]'); await p.waitForTimeout(1200)
ok(await p.$eval('#echoPane', (e) => getComputedStyle(e).display === 'none') && await p.$eval('#score', (e) => !!e.querySelector('svg') && getComputedStyle(e).display !== 'none'), 'terug naar een stuk: partituur weer zichtbaar')
await p.evaluate((v) => v ? localStorage.setItem('hls:last', v) : localStorage.removeItem('hls:last'), lastBefore)
ok(!logs.length, logs.join(' | ') || 'geen paginafouten')
await b.close()
process.exit(fails ? 1 : 0)
