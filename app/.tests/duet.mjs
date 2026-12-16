// Duets and klapduets (SPEC §4.11): two voices, choice of voice, the other voice sounds, tapping along.
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const ID = process.env.DUET || 'p49-1-klapduet'
const V = '/tmp/claude-1000/s/791407600311/scratchpad/v/'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hls:settings') || '{}'); s.layers = { ...(s.layers || {}), duetVoice: 1 }; localStorage.setItem('hls:settings', JSON.stringify(s)) })
const open = async (id) => { await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id); await p.waitForTimeout(1000) }
await open('095-melodie-van-de-taiga')
ok(await p.$eval('#duetChip', (c) => c.hidden), 'geen Duet bij een gewoon stuk')
await open(ID)
ok(!(await p.$eval('#duetChip', (c) => c.hidden)), 'knop Duet zichtbaar')
const staves = await p.$$eval('#score g.measure', (ms) => ms.map((m) => m.querySelectorAll(':scope > g.staff').length))
ok(staves.every((n) => n === 2), `twee notenbalken per maat (${staves.join(',')})`)
const first = await p.$$eval('#score g.measure#m0 g.staff', (s) => s.map((x) => [...x.querySelectorAll('g.note')].map((n) => n.id).join(' ')))
ok(/^n1\b/.test(first[0]) && /^v2n1\b/.test(first[1]), `stem 1 boven, stem 2 onder: ${first.join(' | ')}`)
await p.screenshot({ path: V + `duet-${ID.slice(0, 3)}.png` })
// voice 2: the staves stay as in the book
await p.click('#duetChip'); await p.click('#duetVoice button[data-v="2"]'); await p.waitForTimeout(900)
const sw = await p.$$eval('#score g.measure#m0 g.staff', (s) => s.map((x) => x.querySelector('g.note')?.id))
ok(sw[0] === 'n1' && sw[1] === 'v2n1', `stem 2 gekozen: de notenbalken blijven staan (${sw.join(',')})`)
const ry = await p.$$eval('#score g.measure', (ms) => ms.map((m) => [...m.querySelectorAll('g.rest[id^="r"]')].map((r) => r.closest('g.staff') === m.querySelectorAll(':scope > g.staff')[1])).flat())
ok(ry.every(Boolean), `de rusten van jouw stem liggen in de onderste balk (${ry.length})`)
await p.keyboard.press('Escape')
// play: the cursor follows your voice, in the lower staff
await p.$eval('#countIn', (e) => e.checked && e.click())
await p.click('#play'); await p.waitForTimeout(1500)
const cur = await p.evaluate(() => document.querySelector('#score g.note.current')?.id)
ok(cur && cur.startsWith('v2n'), `de cursor volgt jouw stem (${cur})`)
await p.click('#play')
await p.click('#duetChip'); await p.click('#duetVoice button[data-v="1"]'); await p.waitForTimeout(900); await p.keyboard.press('Escape')
if (ID.includes('klap')) {
  ok(await p.$$eval('#score g.measure#m0 g.staff', (s) => s.every((x) => x.querySelectorAll('path').length >= 1)) && await p.$eval('#score', (s) => !!s.querySelector('g.clef')), 'klapduet: ritmenotatie')
  await p.click('#duetChip'); await p.$eval('#tapOn', (e) => e.checked || e.click()); await p.keyboard.press('Escape')
  ok(!(await p.$eval('#tapBar', (e) => e.hidden)), 'meetikken: de tikbalk staat er')
  // tap exactly on the notes of voice 1, from the player's own timeline
  await p.click('#play')
  const res = await p.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    await sleep(300)
    const btn = document.getElementById('tapBtn')
    const done = []
    const start = performance.now()
    while (performance.now() - start < 6000) {
      await sleep(5)
      const st = window.__hlsTapDebug?.()
      if (!st) break
      const { notes, q } = st
      for (const n of notes) if (!done.includes(n.id) && q >= n.t - 0.01 && q < n.t + 0.08) { btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); done.push(n.id) }
      if (done.length >= notes.length) break
    }
    return document.querySelector('#tapBar .tapsum').textContent
  })
  await p.click('#play')
  ok(/^(1[0-3]|9) op tijd · 0 te vroeg · 0 te laat/.test(res) || /op tijd/.test(res) && !/[1-9] te (vroeg|laat)/.test(res), `op de maat getikt: ${res}`)
  await p.screenshot({ path: V + 'klapduet-tap.png' })
  await p.click('#duetChip'); await p.$eval('#tapOn', (e) => e.checked && e.click()); await p.keyboard.press('Escape')
}
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
