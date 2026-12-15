// Predictive scrolling (wish of David, 2026-12-15): while playing, the next staff line is always
// completely visible before the cursor reaches the end of the current line.
import { chromium } from 'playwright'
const b = await chromium.launch(); const logs = []
const p = await b.newPage({ viewport: { width: 390, height: 700 } }); p.on('pageerror', (e) => logs.push(e.message))
await p.goto('http://localhost:5180/?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate(() => { const s = document.querySelector('#piece'); s.value = '095-melodie-van-de-taiga'; s.dispatchEvent(new Event('change')) })
await p.waitForSelector('#score g.mRest'); await p.waitForTimeout(500)
await p.$eval('#srcTrack', (e) => e.checked && e.click()); await p.$eval('#srcSynth', (e) => e.checked || e.click())
await p.click('#tempoUp'); await p.click('#tempoUp'); await p.click('#tempoUp'); await p.click('#tempoUp'); await p.click('#tempoUp'); await p.click('#tempoUp')
const scrolls = await p.evaluate(() => document.querySelector('#score').scrollHeight > document.querySelector('#score').clientHeight)
await p.click('#play')
let bad = 0, n = 0, maxTop = 0
for (let i = 0; i < 60; i++) {
  await p.waitForTimeout(500)
  const r = await p.evaluate(() => {
    const sc = document.querySelector('#score'), c = sc.getBoundingClientRect()
    const cur = sc.querySelector('g.note.current, g.rest.current'); if (!cur) return null
    const sys = cur.closest('g.system'); let nx = sys.nextElementSibling; while (nx && !nx.classList.contains('system')) nx = nx.nextElementSibling
    const sr = sys.getBoundingClientRect(), nr = cur.getBoundingClientRect()
    // only judge once the cursor is past the middle of its line (the scroll is smooth and starts at the line)
    const late = (nr.left - sr.left) / sr.width > 0.5
    return { late, nextOk: !nx || nx.getBoundingClientRect().bottom <= c.bottom + 1, curOk: sr.top >= c.top - 1, top: sc.scrollTop }
  })
  if (!r) continue
  maxTop = Math.max(maxTop, r.top)
  if (r.late) { n++; if (!r.nextOk || !r.curOk) bad++ }
}
await p.click('#play')
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }
ok(scrolls, 'de taiga past niet op een telefoonscherm: er moet gescrold worden')
ok(maxTop > 0, `de partituur scrolt mee (tot ${Math.round(maxTop)} px)`)
ok(n > 10 && bad === 0, `de volgende notenbalk is altijd al zichtbaar in de tweede helft van de huidige (${n - bad}/${n})`)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
