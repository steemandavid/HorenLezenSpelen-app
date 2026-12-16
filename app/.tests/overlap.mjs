// Overlapping marks in the score (text, numbers, fingerings, signs): for every piece, with the usual
// layers and with all layers on. Against the dev server. OVERLAP_ONLY=<id> for one piece.
import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
await p.goto((process.env.APP_URL || 'http://localhost:5180/') + '?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
const ids = await p.$$eval('#piece option', (os) => os.map((o) => o.value))
const setL = (vals) => p.evaluate((vals) => {
  for (const [id, v] of Object.entries(vals)) { const e = document.getElementById(id); if (e.checked !== v) e.click() }
}, vals)
let total = 0
const configs = process.env.OVERLAP_ALL ? [{ lNames: true, lNums: true, lArtic: true, lDynamiek: true, lBeats: true }, { lNames: false, lNums: true, lArtic: false, lDynamiek: false, lBeats: true }] : [{ lNames: true, lNums: true, lArtic: true, lDynamiek: true, lBeats: true }]
for (const cfg of configs) {
  await setL(cfg)
  for (const id of ids) {
    if (process.env.OVERLAP_ONLY && id !== process.env.OVERLAP_ONLY) continue
    await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id)
    await p.waitForTimeout(700)
    const r = await p.evaluate(() => {
      const sel = 'g.mn, g.dir, g.tempo, g.dynam, text.dyntext, g.fing, g.breath, g.segno, g.coda, g.repeatMark, g.fermata, g.voltaBracket text, g.verse, g.reh, g.mNum, g.jb'
      const els = [...document.querySelectorAll('#score ' + sel)].filter((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[display="none"]'))
      const bx = (e) => {
        const r = e.getBoundingClientRect()
        const words = [...e.querySelectorAll('tspan.text')].map((t) => t.getBoundingClientRect()).filter((x) => x.width > 0)
        if (!words.length || !e.querySelector('tspan.symbol')) return r
        return { left: r.left, right: r.right, top: Math.min(...words.map((w) => w.top)), bottom: Math.max(...words.map((w) => w.bottom)), width: r.width, height: 1 }
      }
      const box = els.map((e) => ({ e, r: bx(e) })).filter((x) => x.r.width > 0 && x.r.height > 0)
      const name = (e) => `${e.tagName === 'text' ? 'text.' : ''}${(e.getAttribute('class') || '').split(' ')[0]}(${(e.textContent || '').trim().slice(0, 14)})@${e.closest('g.measure')?.id ?? (e.dataset?.m ? 'm' + e.dataset.m : '-')}`
      const out = []
      for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {
        const a = box[i], c = box[j]
        if (a.e.contains(c.e) || c.e.contains(a.e)) continue
        const w = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left)
        const h = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top)
        if (w > 1.5 && h > 1.5) out.push(`${name(a.e)} x ${name(c.e)} (${w.toFixed(0)}x${h.toFixed(0)})`)
      }
      return out
    })
    total += r.length
    if (r.length) console.log(`${id} ${JSON.stringify(cfg)}:\n  ` + r.join('\n  '))
  }
}
console.log(`overlappingen: ${total}`); console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (total || logs.length) process.exit(1)
