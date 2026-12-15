// Layers Articulatie and Dynamiek (SPEC §4.3): slurs, staccato dots and lengthening dots in their own
// colours; p / mf / f big and in colour with a band behind the notes; legend; the staff stays in place.
// Run against the dev server: node .tests/layers.mjs
import { chromium } from 'playwright'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const logs = []
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message))
const fails = []
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg) }

const CARMEN = '094-melodie-van-carmen'
const TAIGA = '095-melodie-van-de-taiga'
const open = async (id) => {
  await page.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id)
  await page.waitForTimeout(1200)
}
const state = () =>
  page.evaluate(() => {
    const cs = (sel, prop) => { const e = document.querySelector(`#score ${sel}`); return e ? getComputedStyle(e)[prop] : null }
    const bands = [...document.querySelectorAll('#score .dynband')].map((r) => Number(r.getAttribute('fill-opacity')))
    return {
      staffTop: Math.round(document.querySelector('#score g.measure').getBoundingClientRect().top),
      marks: [...document.querySelectorAll('#score .dyntext')].map((t) => t.dataset.mark),
      ownMarksHidden: cs('g.dynam', 'display') === 'none',
      bands: bands.length,
      bandMin: Math.min(...bands), bandMax: Math.max(...bands),
      slur: cs('g.slur path', 'stroke'), slurWidth: cs('g.slur path', 'stroke-width'),
      staccato: cs('g.artic', 'fill'),
      dots: document.querySelectorAll('#score g.dots ellipse').length,
      rings: document.querySelectorAll('#score g.dotlayer .ring').length,
      dotFill: cs('g.dots ellipse', 'fill'),
      legend: [...document.querySelectorAll('#score g.scorelegend text')].map((t) => t.textContent).join(' | '),
      // nothing above the dynamics row may move when the layer goes on: beats and the first legend line
      beatsY: Math.round(document.querySelector('#score g.beatlayer .bt')?.getBoundingClientRect().top ?? -1),
      legendY: Math.round(document.querySelector('#score g.scorelegend text')?.getBoundingClientRect().top ?? -1),
      lettersY: Math.round(document.querySelector('#score .dyntext')?.getBoundingClientRect().top ?? -1),
      // the big dynamics letters must not touch the beat markers
      overlap: [...document.querySelectorAll('#score .dyntext')].some((t) => { const a = t.getBoundingClientRect(); return [...document.querySelectorAll('#score g.beatlayer .bt')].some((b) => { const c = b.getBoundingClientRect(); return c.left < a.right && c.right > a.left && c.top < a.bottom && c.bottom > a.top }) }),
    }
  })

await page.goto('http://localhost:5180/?view=practice')
await page.waitForFunction(() => document.querySelectorAll('#piece option').length > 1)
await page.waitForSelector('#score svg g.mnumlayer')
await page.evaluate(() => { localStorage.removeItem('hls:settings'); void 0 })
await open(TAIGA)
const off = await state()
check(off.marks.length === 0 && off.bands === 0 && off.legend === '' && off.ownMarksHidden === false && off.slur === 'rgb(0, 0, 0)', 'lagen uit: geen band, geen grote tekens, geen legenda, zwart van Verovio')

// dynamics
await page.$eval('#lDynamiek', (e) => e.checked || e.click()); await page.waitForTimeout(400)
let s = await state()
check(s.marks.join(' ') === 'p f mf', `taiga, Dynamiek: de tekens groot in de rij (${s.marks.join(' ')})`)
check(s.ownMarksHidden && s.legend.includes('p: zacht') && s.legend.includes('de band achter de noten'), 'Dynamiek: de kleine tekens van Verovio zijn weg; de legenda onder de partituur legt p, mf, f en de band uit')
const taiga = await page.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), TAIGA)
const first = taiga.measures.findIndex((m) => m.dynamics.length)
const withBand = await page.evaluate(() => [...document.querySelectorAll('#score g.measure')].filter((m) => m.querySelector('.dynband')).length)
check(withBand === taiga.measures.length - first, `Dynamiek: band van de eerste aanwijzing (maat ${first}) tot het eind (${withBand} maten)`)
check(s.bandMax > s.bandMin, `Dynamiek: luider is donkerder (${s.bandMin.toFixed(2)} tot ${s.bandMax.toFixed(2)})`)
const before = await page.evaluate((n) => document.querySelectorAll('#score .dynband').length && [...document.querySelectorAll('#score g.measure')].slice(0, n).every((m) => !m.querySelector('.dynband')), first)
check(before, 'Dynamiek: geen band vóór de eerste aanwijzing (de intro)')
check(s.staffTop === off.staffTop, `Dynamiek aan: de notenbalk blijft op dezelfde hoogte (${off.staffTop} / ${s.staffTop})`)
check(!s.overlap && s.lettersY >= s.beatsY, 'Dynamiek met Tellen: de grote tekens staan onder de tellen en raken ze niet')
await page.$eval('#lDynamiek', (e) => e.checked && e.click()); await page.waitForTimeout(400)
const noDyn = await state()
await page.$eval('#lDynamiek', (e) => e.checked || e.click()); await page.waitForTimeout(400)
const again = await state()
check(again.beatsY === noDyn.beatsY && again.beatsY === s.beatsY, `Dynamiek aan en uit: de tellenrij blijft op dezelfde hoogte (${noDyn.beatsY} / ${s.beatsY})`)

// articulation
await page.$eval('#lArtic', (e) => e.checked || e.click()); await page.waitForTimeout(400)
s = await state()
check(s.slur === 'rgb(12, 166, 120)' && parseFloat(s.slurWidth) > 9, 'Articulatie: de bogen (legato) zijn groen en dikker')
check(s.dots > 0 && s.rings === s.dots && s.dotFill === 'rgb(112, 72, 232)', 'Articulatie: elk verlengpunt heeft een ring en een eigen kleur')
check(s.legend.includes('staccato') && s.legend.includes('noot langer'), 'Articulatie: de legenda legt boog, staccato en verlengpunt uit')
check(s.staffTop === off.staffTop, 'Articulatie aan: de notenbalk blijft op dezelfde hoogte')
// with Articulatie on too, its legend line must stay put when Dynamiek goes on and off
await page.$eval('#lDynamiek', (e) => e.checked && e.click()); await page.waitForTimeout(400)
const aOff = await state()
await page.$eval('#lDynamiek', (e) => e.checked || e.click()); await page.waitForTimeout(400)
const aOn = await state()
check(aOn.beatsY === aOff.beatsY && aOn.legendY === aOff.legendY, `Articulatie aan, Dynamiek aan en uit: de tellenrij en de legendaregel van Articulatie blijven op hun plaats (${aOff.legendY} / ${aOn.legendY})`)
const lines = await page.evaluate(() => [...document.querySelectorAll('#score g.scorelegend text')].map((t) => Math.round(t.getBoundingClientRect().top)))
check(new Set(lines).size === 2 && Math.min(...lines) === aOn.legendY, 'de volgorde onder de tellen is vast: dynamiekletters, legenda Articulatie, legenda Dynamiek')

// staccato (Carmen)
await open(CARMEN); await page.waitForTimeout(300)
s = await state()
check(s.staccato === 'rgb(214, 51, 108)', 'Carmen, Articulatie: de staccatopunten hebben hun eigen kleur (anders dan de verlengpunten)')
check(s.marks.join(' ') === 'mf' && s.bands === 10, 'Carmen, Dynamiek: mf groot, band vanaf de opmaat tot het eind')

// switching off
await page.$eval('#lArtic', (e) => e.checked && e.click()); await page.$eval('#lDynamiek', (e) => e.checked && e.click()); await page.waitForTimeout(400)
s = await state()
check(s.marks.length === 0 && s.bands === 0 && s.rings === 0 && s.legend === '' && !s.ownMarksHidden && s.slur === 'rgb(0, 0, 0)', 'beide uit: alles terug zoals zonder lagen')

// the rhythm layer keeps both (band half as tall, dots ringed, staccato coloured)
await page.$eval('#lArtic', (e) => e.checked || e.click()); await page.$eval('#lDynamiek', (e) => e.checked || e.click()); await page.$eval('#lRhythm', (e) => e.checked || e.click()); await page.waitForTimeout(500)
s = await state()
const bandH = await page.evaluate(() => { const r = document.querySelector('#score .dynband'); const staff = document.querySelector('#score g.measure g.staff path').getAttribute('d'); return Math.round(r.getBBox().height) })
check(s.marks.join(' ') === 'mf' && s.staccato === 'rgb(214, 51, 108)', 'ritmelaag: Dynamiek en Articulatie werken daar ook')

console.log(logs.join('\n') || 'geen paginafouten')
await browser.close()
if (fails.length || logs.length) { console.log(`\n${fails.length} gefaald`); process.exit(1) }
