// Help-knop rechtsboven (tablet en gsm, alle tabbladen) en helpvenster met naamsvermelding en licentie.
import { chromium } from 'playwright'
const URL = process.env.URL || 'http://localhost:5180/'
const b = await chromium.launch()
let ok = 0, bad = 0
const t = (c, m) => { if (c) ok++; else { bad++; console.log('FOUT:', m) } }
for (const [name, vp, mob] of [['tablet', { width: 1280, height: 800 }, false], ['portret', { width: 800, height: 1200 }, false], ['gsm', { width: 412, height: 860 }, true]]) {
  const p = await b.newPage({ viewport: vp, isMobile: mob, hasTouch: mob })
  for (const view of ['practice', 'today', 'lesson']) {
    await p.goto(URL + '?view=' + view); await p.waitForSelector('#helpBtn'); await p.waitForTimeout(view === 'practice' ? 1500 : 600)
    const r = await p.evaluate(() => {
      const h = document.getElementById('helpBtn').getBoundingClientRect(), top = document.getElementById('top').getBoundingClientRect()
      const others = [...document.querySelectorAll('#top > *')].filter((e) => e.id !== 'helpBtn' && e.offsetParent && !e.classList.contains('sr-select'))
        .map((e) => e.getBoundingClientRect()).filter((o) => o.width && !(o.right <= h.left || o.left >= h.right || o.bottom <= h.top || o.top >= h.bottom))
      return { right: top.right - h.right, top: h.top - top.top, overlap: others.length, vw: innerWidth, sw: document.documentElement.scrollWidth }
    })
    t(r.right >= 4 && r.right <= 16, `${name}/${view}: niet rechts (${r.right})`)
    t(r.top <= 12, `${name}/${view}: niet bovenaan (${r.top})`)
    t(r.overlap === 0, `${name}/${view}: overlapt ${r.overlap} elementen`)
    t(r.sw <= r.vw, `${name}/${view}: horizontaal scrollen`)
  }
  await p.click('#helpBtn'); await p.waitForTimeout(300)
  const d = await p.evaluate(() => { const d = document.getElementById('helpDlg'); return { open: d.open, txt: d.innerText, secs: d.querySelectorAll('.hsec').length, toc: d.querySelectorAll('.htoc a').length } })
  t(d.open, name + ': venster niet open')
  t(d.secs >= 10 && d.toc === d.secs, name + ': secties/inhoud ' + d.secs + '/' + d.toc)
  for (const w of ['David Steeman', 'Claude', 'Opus 5.5', 'Qwen3.8', 'MIT-licentie', 'De Haske', 'aangekocht', 'CC BY 3.0', 'Verovio']) t(d.txt.includes(w), name + ': mist ' + w)
  await p.click('.htoc a[href="#h-over"]'); await p.waitForTimeout(800)
  t(await p.evaluate(() => { const r = document.getElementById('h-over').getBoundingClientRect(), b = document.querySelector('#helpDlg .hbody').getBoundingClientRect(); return r.top < b.bottom && r.bottom > b.top }), name + ': inhoud springt niet')
  if (name === 'gsm') await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/help-gsm.png' })
  else if (name === 'tablet') { await p.evaluate(() => document.querySelector('#helpDlg .hbody').scrollTop = 0); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/help-tablet.png' }) }
  await p.click('.hclose'); await p.waitForTimeout(200)
  t(!(await p.evaluate(() => document.getElementById('helpDlg').open)), name + ': sluit niet')
  await p.click('#helpBtn'); await p.keyboard.press('Escape'); await p.waitForTimeout(200)
  t(!(await p.evaluate(() => document.getElementById('helpDlg').open)), name + ': Escape sluit niet')
  if (name === 'gsm') { await p.goto(URL + '?view=practice'); await p.waitForTimeout(1200); await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/help-gsmtop.png', clip: { x: 0, y: 0, width: 412, height: 260 } }) }
  await p.close()
}
console.log(`help: ${ok} goed, ${bad} fout`)
await b.close(); process.exit(bad ? 1 : 0)
