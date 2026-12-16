// Tap on a measure in the score = play from there; drag over measures = a phrase of your own (wish of David, 2026-12-16).
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const b = await chromium.launch(); const logs = []
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const ID = '095-melodie-van-de-taiga'
for (const touch of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: touch })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => logs.push(e.message))
  await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
  await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, ID); await p.waitForTimeout(1200)
  const piece = await p.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), ID)
  const center = (mi) => p.$eval(`#score g.measure#m${mi} g.staff`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
  const tag = touch ? '(aanraken)' : '(muis)'
  // tap: plays from that measure
  await p.$eval('#countIn', (e) => e.checked && e.click())
  const c6 = await center(6)
  if (touch) await p.touchscreen.tap(c6.x, c6.y); else await p.mouse.click(c6.x, c6.y)
  await p.waitForTimeout(900)
  const st = await p.evaluate(() => ({ playing: document.querySelector('#play').classList.contains('on'), where: document.querySelector('#where').textContent, n: document.querySelector('#score g.mnumlayer g.mn.cur')?.dataset.m }))
  ok(st.playing && st.n === '6', `tik op maat ${piece.measures[6].number}: speelt vanaf daar ${tag} (${st.where}, ${st.n})`)
  ok(await p.$eval('#zinLabel', (e) => e.textContent) === 'Zin', `tik maakt geen zin ${tag}`)
  await p.click('#play'); await p.waitForTimeout(300)
  // drag from measure 5 to measure 8: a phrase
  const a = await center(5), z = await center(8)
  if (touch) {
    // a sideways finger drag (CDP touch events, as on a tablet)
    const cdp = await ctx.newCDPSession(p)
    const pt = (x, y) => [{ x, y, id: 1 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(a.x, a.y) })
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(a.x + ((z.x - a.x) * i) / 12, a.y + ((z.y - a.y) * i) / 12) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await p.mouse.move(a.x, a.y); await p.mouse.down()
    for (let i = 1; i <= 12; i++) await p.mouse.move(a.x + ((z.x - a.x) * i) / 12, a.y + ((z.y - a.y) * i) / 12)
    ok(await p.evaluate(() => document.querySelectorAll('#score rect.taprect').length) === 0, `tijdens het slepen geen kader rond de eerste maat ${tag}`)
    await p.mouse.up()
  }
  await p.waitForTimeout(600)
  const want = `Maat ${piece.measures[5].number}–${piece.measures[8].number}`
  const label = await p.$eval('#zinLabel', (e) => e.textContent)
  ok(label === want, `slepen van maat ${piece.measures[5].number} tot ${piece.measures[8].number}: zin "${label}" ${tag}`)
  ok(!(await p.evaluate(() => document.querySelector('#play').classList.contains('on'))), `slepen speelt niet af ${tag}`)
  const dim = await p.$$eval('#score g.measure', (ms) => ms.filter((m) => !m.classList.contains('dim')).map((m) => m.id).join(' '))
  ok(dim === 'm5 m6 m7 m8', `enkel de zin is niet grijs: ${dim} ${tag}`)
  // a tap inside the phrase plays from there to the end of the phrase
  const c7 = await center(7)
  if (touch) await p.touchscreen.tap(c7.x, c7.y); else await p.mouse.click(c7.x, c7.y)
  await p.waitForTimeout(400)
  const cur7 = await p.evaluate(() => document.querySelector('#score g.mnumlayer g.mn.cur')?.dataset.m)
  ok(cur7 === '7' && await p.$eval('#zinLabel', (e) => e.textContent) === want, `tik in de zin: speelt vanaf daar, de zin blijft ${tag} (${cur7})`)
  await p.click('#play')
  // a tap outside the phrase: the whole piece
  const c2 = await center(2)
  if (touch) await p.touchscreen.tap(c2.x, c2.y); else await p.mouse.click(c2.x, c2.y)
  await p.waitForTimeout(900)
  ok(await p.$eval('#zinLabel', (e) => e.textContent) === 'Zin' && await p.evaluate(() => document.querySelector('#score g.mnumlayer g.mn.cur')?.dataset.m) === '2', `tik buiten de zin: hele stuk vanaf daar ${tag}`)
  await p.click('#play')
  // a drag over the whole piece: "Hele stuk"
  const first = await center(piece.playOrder[0]), last = await center(piece.playOrder[piece.playOrder.length - 1])
  await p.mouse.move(first.x, first.y); await p.mouse.down()
  for (let i = 1; i <= 20; i++) await p.mouse.move(first.x + ((last.x - first.x) * i) / 20, first.y + ((last.y - first.y) * i) / 20)
  await p.mouse.up(); await p.waitForTimeout(500)
  ok(await p.$eval('#zinLabel', (e) => e.textContent) === 'Zin' && await p.$$eval('#score g.measure.dim', (m) => m.length) === 0, `slepen over het hele stuk: Hele stuk ${tag}`)
  await p.click('.chip[data-pop="zin"]'); await p.waitForTimeout(200)
  ok(await p.$eval('#phraseList .pchip.on', (b) => b.dataset.key) === 'all', `bij Zin is Hele stuk aangeduid ${tag}`)
  await p.keyboard.press('Escape')
  await ctx.close()
}
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
