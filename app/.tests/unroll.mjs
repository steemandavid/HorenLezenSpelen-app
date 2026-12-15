// "Partituur uitgeklapt" (SPEC §4.6): repeats, voltas and D.S. al Coda written out in playing order,
// with predictive scrolling while playing. Against the dev server.
import { chromium } from 'playwright'
const b = await chromium.launch(); const logs = []
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); p.on('pageerror', (e) => logs.push(e.message))
await p.goto('http://localhost:5180/?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
const open = async (id) => { await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id); await p.waitForTimeout(900) }
const setUnroll = async (v) => { await p.$eval('#lUnroll', (e, v) => { if (e.checked !== v) e.click() }, v); await p.waitForTimeout(900) }
await setUnroll(false)
await open('095-melodie-van-de-taiga')
const rolled = await p.$$eval('#score g.measure', (ms) => ms.length)
await setUnroll(true)
const r = await p.evaluate(() => ({
  measures: document.querySelectorAll('#score g.measure').length,
  endings: document.querySelectorAll('#score g.ending').length,
  repeats: [...document.querySelectorAll('#score g.barLine')].filter((b) => b.querySelectorAll('ellipse, circle').length).length,
  texts: [...document.querySelectorAll('#score g.dir')].map((d) => d.textContent.trim()).filter(Boolean),
  strip: document.querySelectorAll('#strip .box').length,
  nums: [...document.querySelectorAll('#score g.mnumlayer g.mn')].map((g) => g.textContent).join(' '),
}))
ok(rolled === 24 && r.measures === 46 && r.strip === 46, `taiga: ${rolled} maten in het boek, uitgeklapt ${r.measures} in speelvolgorde`)
ok(!r.endings && !r.repeats, 'geen voltahaken of herhalingstekens meer')
ok(['herhaling', 'volta 1', 'volta 2', 'na D.S.', 'Coda'].every((t) => r.texts.some((x) => x.includes(t))), `opschriften bij herhaling en sprong: ${r.texts.filter((t) => /herhaling|volta|D\.S\.|Coda/.test(t)).join(' | ')}`)
ok(!r.texts.some((t) => /D\.S\. al Coda|^Fine$/.test(t)), 'geen D.S. al Coda of Fine meer')
ok(r.texts.filter((t) => t.includes('herhaling')).length === 2 && r.texts.filter((t) => t.includes('na D.S.')).length === 1, 'twee herhalingen (maat 1 en maat 10) en één D.S.')
ok(/^i i i i 1 2 3 4 5 6 7 8 1 2 3/.test(r.nums), `maatnummers van het boek: ${r.nums.slice(0, 60)}…`)
// a phrase in the unrolled score and the tap mapping: tap measures k=12 (volta 2 measure 9) and 14
await p.click('#strip .box[data-k="12"]'); await p.click('#strip .box[data-k="14"]'); await p.waitForTimeout(300)
ok(await p.evaluate(() => [...document.querySelectorAll('#score g.measure:not(.dim)')].map((m) => m.id).join()) === 'm12,m13,m14', 'zin over uitgeklapte maten: enkel die maten in kleur')
await p.click('.chip[data-pop="zin"]'); await p.click('#phraseList .pchip[data-key="all"]'); await p.keyboard.press('Escape')
// overlaps in the unrolled score
const ov = await p.evaluate(() => {
  const els = [...document.querySelectorAll('#score g.mn, #score g.dir, #score g.fing, #score g.breath')]
  const bx = els.map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.width > 0)
  let n = 0
  for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
    const a = bx[i].r, c = bx[j].r
    if (bx[i].e.contains(bx[j].e) || bx[j].e.contains(bx[i].e)) continue
    if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1.5) n++
  }
  return n
})
ok(ov === 0, `geen overlappende tekens in de uitgeklapte partituur (${ov})`)
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/unroll.png' })
// playing: the cursor runs through all 46 measures in order and the score scrolls predictively (phone)
await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(800)
await p.$eval('#srcTrack', (e) => e.checked && e.click()); await p.$eval('#srcSynth', (e) => e.checked || e.click())
for (let i = 0; i < 8; i++) await p.click('#tempoUp')
await p.click('#play')
let bad = 0, n = 0, maxTop = 0, maxK = -1, order = true, lastK = -1
for (let i = 0; i < 240; i++) {
  await p.waitForTimeout(400)
  const s = await p.evaluate(() => {
    const sc = document.querySelector('#score'), c = sc.getBoundingClientRect()
    const cur = sc.querySelector('g.note.current, g.rest.current, g.mRest.current'); if (!cur) return null
    const k = Number(cur.closest('g.measure').id.slice(1))
    const sys = cur.closest('g.system'); let nx = sys.nextElementSibling; while (nx && !nx.classList.contains('system')) nx = nx.nextElementSibling
    const sr = sys.getBoundingClientRect(), nr = cur.getBoundingClientRect()
    const late = (nr.left - sr.left) / sr.width > 0.5
    return { k, late, nextOk: !nx || nx.getBoundingClientRect().bottom <= c.bottom + 1, curOk: cur.closest('g.measure').querySelector('g.staff').getBoundingClientRect().top >= c.top - 1, top: sc.scrollTop }
  })
  if (!s) continue
  if (s.k < lastK && s.k > 3 && lastK < 44) order = false // only a loop back to the start may go backwards
  lastK = s.k; maxK = Math.max(maxK, s.k); maxTop = Math.max(maxTop, s.top)
  if (s.late) { n++; if (!s.nextOk || !s.curOk) bad++ }
}
await p.click('#play')
ok(maxK >= 40, `de cursor loopt door de uitgeklapte maten tot maat ${maxK}`)
ok(order, 'de cursor springt niet terug (geen herhalingen meer in beeld)')
ok(maxTop > 300, `de partituur scrolt mee (tot ${Math.round(maxTop)} px)`)
ok(n > 10 && bad === 0, `de volgende notenbalk is altijd al zichtbaar in de tweede helft van de huidige (${n - bad}/${n})`)
await p.setViewportSize({ width: 1180, height: 820 })
await setUnroll(false)
ok(await p.$$eval('#score g.measure', (ms) => ms.length) === 24, 'uit: weer de partituur van het boek')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
