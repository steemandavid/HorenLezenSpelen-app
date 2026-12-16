// "Uitgeklapt" with a duet (wish of David, 2026-12-16): both voices written out in playing order.
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const ID = process.env.DUET || 'p51-2-swingmars'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, ID); await p.waitForTimeout(1200)
const piece = await p.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), ID)
await p.click('.chip[data-pop="weerg"]'); await p.$eval('#lUnroll', (e) => e.checked || e.click()); await p.waitForTimeout(1200); await p.keyboard.press('Escape')
const info = await p.evaluate(() => { const ms = [...document.querySelectorAll('#score g.measure')]; return { n: ms.length, staves: [...new Set(ms.map((m) => m.querySelectorAll(':scope > g.staff').length))], v2: document.querySelectorAll('#score g.note[id^="v2n"]').length, v1: document.querySelectorAll('#score g.note[id^="n"]').length, endings: document.querySelectorAll('#score g.ending').length } })
const want = (list) => piece.playOrder.reduce((s, mi) => s + list.filter((n) => n.measure === mi).length, 0)
ok(info.n === piece.playOrder.length && info.staves.join() === '2', `uitgeklapt: ${info.n} maten, twee balken`)
ok(info.v1 === want(piece.notes) && info.v2 === want(piece.partner), `beide stemmen voluit: ${info.v1} + ${info.v2} noten`)
ok(info.endings === 0, 'geen volta-haken meer')
await p.click('#duetChip'); await p.click('#duetVoice button[data-v="2"]'); await p.waitForTimeout(900); await p.keyboard.press('Escape')
await p.$eval('#countIn', (e) => e.checked && e.click()); await p.click('#play'); await p.waitForTimeout(2000)
const cur = await p.evaluate(() => document.querySelector('#score g.note.current')?.id)
ok(/^v2n\d+u\d+$/.test(cur ?? ''), `stem 2: de cursor volgt de uitgeklapte onderste stem (${cur})`)
await p.click('#play')
await p.click('#duetChip'); await p.click('#duetVoice button[data-v="1"]'); await p.waitForTimeout(500); await p.keyboard.press('Escape')
await p.click('.chip[data-pop="weerg"]'); await p.$eval('#lUnroll', (e) => e.checked && e.click()); await p.waitForTimeout(500)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
