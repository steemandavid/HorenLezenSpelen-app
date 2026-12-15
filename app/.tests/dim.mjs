// A chosen phrase: the other measures turn completely grey, including beams, slurs, ties,
// volta brackets and the big dynamics marks (wish of David, 2026-12-15). Against the dev server.
import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto('http://localhost:5180/?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate(() => { const s = document.querySelector('#piece'); s.value = '095-melodie-van-de-taiga'; s.dispatchEvent(new Event('change')) })
await p.waitForSelector('#score g.mRest'); await p.waitForTimeout(400)
await p.click('.chip[data-pop="weerg"]'); await p.$eval('#lArtic', (e) => e.checked || e.click()); await p.$eval('#lDynamiek', (e) => e.checked || e.click()); await p.keyboard.press('Escape'); await p.waitForTimeout(400)
await p.click('#strip .box[data-k="8"]'); await p.click('#strip .box[data-k="11"]'); await p.waitForTimeout(400)
const r = await p.evaluate(() => {
  const grey = (e) => { for (let n = e; n; n = n.parentElement) if (n.classList?.contains('dim')) return getComputedStyle(n).opacity < 0.5; return false }
  const sel = new Set([...document.querySelectorAll('#score g.measure:not(.dim)')].map((m) => m.id))
  const parts = [...document.querySelectorAll('#score g.beam, #score g.slur, #score g.tie, #score g.note, #score g.artic, #score g.dots')]
  const wrong = parts.filter((e) => sel.has(e.closest('g.measure')?.id) === grey(e))
  const endings = [...document.querySelectorAll('#score g.ending')].map((e) => grey(e))
  const dyn = [...document.querySelectorAll('#score g.dynlayer .dyntext')].map((t) => ({ m: t.dataset.m, grey: grey(t) }))
  return { sel: [...sel], parts: parts.length, wrong: wrong.map((e) => e.getAttribute('class')), endings, dyn }
})
ok(r.sel.join() === 'm8,m9,m10,m11', `zin maat 5 tot 8: enkel die maten in kleur (${r.sel})`)
ok(r.parts > 50 && !r.wrong.length, `noten, waardestrepen, bogen, overbindingen, articulatie en punten: grijs buiten de zin, niet erin (${r.parts} onderdelen${r.wrong.length ? `, fout: ${r.wrong.join(' ')}` : ''})`)
ok(r.endings.length === 2 && !r.endings[0] && r.endings[1], 'volta 1 (in de zin) in kleur, volta 2 grijs')
ok(r.dyn.length > 0 && r.dyn.every((d) => d.grey), `grote dynamiektekens buiten de zin grijs (${r.dyn.length})`)
await p.click('.chip[data-pop="zin"]'); await p.click('#phraseList .pchip[data-key="all"]'); await p.waitForTimeout(300)
ok(await p.evaluate(() => !document.querySelector('#score .dim')), 'hele stuk: niets meer grijs')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails) process.exit(1)
