// Visible metronome on the staff (SPEC §4.4): one marker per beat per measure, markers light up
// in step with the cursor, rests lighting up, the count-in of a piece that starts with a pickup
// ("Tel – – 3 4": the missing beats are silent rests, the ticks fall on the pickup notes), "&" markers, layer off.
// Run against the dev server: node .tests/beats.mjs   (screenshots in $OUT, default /tmp)
import { chromium } from 'playwright'
const out = process.env.OUT || '/tmp'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const logs = []
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message))
const fails = []
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg) }

const state = () =>
  page.evaluate(() => {
    const count = document.querySelector('#count')
    return {
      where: document.querySelector('#where').textContent,
      lit: [...document.querySelectorAll('#score g.beatlayer .bt.cur')].map((e) => `${e.parentElement.dataset.m}:${e.querySelector('text')?.textContent ?? '&'}`),
      rings: document.querySelectorAll('#score g.beatlayer .rr.cur').length,
      cur: [...document.querySelectorAll('#score g.note.current, #score g.rest.current, #score g.mRest.current')].map((e) => e.id).join(','),
      num: document.querySelector('#score g.mnumlayer g.cur')?.dataset.m ?? '',
      count: count.hidden ? null : [...document.querySelectorAll('#count .c')].map((e) => (e.classList.contains('on') ? `[${e.textContent}]` : e.textContent)).join(' '),
    }
  })

const sample = async (ms) => {
  const seen = []
  const until = Date.now() + ms
  while (Date.now() < until) {
    const s = await state()
    const key = JSON.stringify(s)
    if (seen[seen.length - 1]?.key !== key) seen.push({ key, s })
  }
  return seen.map((x) => x.s)
}

/** Tap a note in the score: Playwright does not count a click on an svg group as a hit, so use the mouse at its place. */
const tapNote = async (sel) => {
  const h = await page.$(sel)
  await h.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const b = await h.boundingBox()
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}
const frames = () => page.evaluate(() => document.querySelectorAll('#score rect.taprect').length)

/** Choose what sounds: 'track' (book track), 'synth' (generated trumpet), 'both' or 'none' (two switches). */
const setSource = async (v) => {
  await page.$eval('#srcTrack', (e, v) => e.checked !== v && e.click(), v === 'track' || v === 'both')
  await page.$eval('#srcSynth', (e, v) => e.checked !== v && e.click(), v === 'synth' || v === 'both')
}

const ids = ['094-melodie-van-carmen', '095-melodie-van-de-taiga']
await page.goto('http://localhost:5180/?view=practice')
await page.waitForSelector('#score svg')
await page.evaluate(() => localStorage.removeItem('hls:settings'))
for (const id of ids) {
  await page.selectOption('#piece', id)
  await page.waitForSelector('#score svg g.beatlayer')
  await page.waitForTimeout(300)
  // expected beats straight from the content JSON
  const piece = await page.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), id)
  const got = await page.evaluate(() => [...document.querySelectorAll('#score g.beatlayer g[data-m]')].map((g) => `${g.dataset.m}=${g.querySelectorAll('.bt:not(.ob)').length}`).join(' '))
  const want = piece.measures.map((m, i) => `${i}=${m.beatsActual}`).join(' ')
  check(got === want, `${id}: één marker per tel per maat (${got === want ? piece.measures.length + ' maten' : `got ${got} want ${want}`})`)
}

// metronome only (synth clock), whole piece, 70 %: markers follow the cursor measure by measure
await page.evaluate(() => localStorage.removeItem('hls:settings'))
await page.selectOption('#piece', ids[0])
await page.waitForSelector('#score svg g.beatlayer')
await page.evaluate(() => void 0)
await setSource('none')
await page.$eval('#lOffbeats', (e) => e.checked || e.click())
await page.$eval('#rhythmClick', (e) => e.click())
await page.click('#play')
const trace = await sample(9500)
await page.screenshot({ path: `${out}/40-beats-playing.png` })
await page.click('#play')
console.log(trace.map((s) => `${s.where || '-'} | ${s.lit.join(' ') || '-'} | ring ${s.rings} | ${s.count ?? ''} | ${s.cur}`).join('\n'))
const piece = await page.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), ids[0])
const intro = trace.filter((s) => s.count !== null)
// the count-in follows the book: Carmen has "half half kwart kwart" (6 beats) before the pickup si, sib
check(intro.some((s) => s.count === '[1] 2 3 4 1 2') && trace.some((s) => s.count === '1 2 3 4 1 [2]'), 'aftellen zoals in het boek: "Tel 1 2 3 4 | 1 2", zes tellen vóór de opmaat')
check(intro.every((s) => s.cur === ''), 'aftellen: de noten komen pas na de zes tellen')
check(trace.some((s) => s.count === null && s.where === 'Maat 0' && s.cur === 'n1' && s.lit.includes('0:3')), 'daarna de opmaatnoten op tel 3 en 4 van de partituur')
// num: the measure whose number lights up (the bar with the play order is gone, the number above the measure took over)
const inPiece = trace.filter((s) => s.num !== '' && !s.where.startsWith('Aftellen'))
check(inPiece.length > 10, 'metronoom: de maat loopt mee')
const wrongMeasure = inPiece.filter((s) => s.lit.some((l) => Number(l.split(':')[0]) !== Number(s.num)))
check(wrongMeasure.length === 0, `oplichtende tel ligt in de maat van de cursor (${wrongMeasure.length} fout)`)
const noBeat = inPiece.filter((s) => s.lit.length === 0)
check(noBeat.length === 0, 'altijd een tel aan het licht')
const both = inPiece.filter((s) => s.lit.length === 2)
check(both.length > 0 && both.every((s) => s.lit.some((l) => l.endsWith(':&'))), '"&"-markering licht op na de halve tel')
check(inPiece.some((s) => s.rings > 0), 'ritmetik: ring rond de nootkop op het moment van de aanslag')

await page.evaluate(() => localStorage.removeItem('hls:settings'))
await page.goto('http://localhost:5180/?view=practice')
await page.waitForSelector('#score svg g.beatlayer')

// with the book track the count-in is the real measure before the phrase, lit on the score
await page.evaluate(() => void 0)
await setSource('track')
const boxK = (n, from = 0) => page.evaluate(([n, from]) => [...document.querySelectorAll('#strip .box')].find((b) => b.textContent === String(n) && Number(b.dataset.k) >= from)?.dataset.k, [n, from])
const k5 = await boxK(5); await page.click(`#strip .box[data-k="${k5}"]`)
await page.click(`#strip .box[data-k="${await boxK(8, Number(k5))}"]`)
await page.waitForTimeout(200)
check(!(await page.isChecked('#countIn')), 'eigen zin: aftellen gaat vanzelf uit')
await page.$eval('#countIn', (e) => e.checked || e.click()) // by hand back on, to test the count-in of a phrase
const dimmed = await page.evaluate(() => document.querySelectorAll('#score g.beatlayer .bt.dim').length)
check(dimmed > 0, `zin gekozen: tellen buiten de zin gedimd (${dimmed} tellen)`)
await page.click('#play')
const t2 = await sample(6000)
await page.click('#play')
console.log(t2.map((s) => `${s.where || '-'} | ${s.lit.join(' ') || '-'} | ${s.count ?? ''}`).join('\n'))
const lead = piece.playOrder[4]
check(t2.some((s) => s.where === 'Aftellen…' && s.lit.some((l) => l.startsWith(`${lead}:`))), 'aftellen: de maat vóór de zin (maat 4) licht op in de partituur')
check(t2.some((s) => s.num === String(piece.playOrder[5])), 'boek-track: cursor in de zin na het aftellen')

// rests light up like notes: the quarter rest in Carmen maat 4 (second time through, exactly on beat 2) and the intro of the taiga
await setSource('none')
// a custom phrase by tapping a box of the measure numbers twice: the first tap gets a frame, the second ends
// the phrase (in the score itself a tap plays from there and a drag makes a phrase: .tests/taps.mjs)
const k4 = piece.playOrder.indexOf(4)
await page.click(`#strip .box[data-k="${k4}"]`)
const framed = await frames()
await page.click(`#strip .box[data-k="${k4}"]`)
check(framed === 1 && (await frames()) === 0, 'eigen zin: de aangetikte beginmaat krijgt een kader, weg na de tweede tik')
await page.click('#play')
const t3 = await sample(9000)
await page.click('#play')
console.log(t3.map((s) => `${s.where || '-'} | ${s.lit.join(' ') || '-'} | ${s.count ?? ''} | ${s.cur}`).join('\n'))
const onRest = t3.filter((s) => s.cur === 'r4n1')
check(onRest.length > 0 && onRest.every((s) => s.lit.join(' ') === '4:2'), 'rust: de kwarttrust licht op, precies zolang als tel 2 brandt')
check(t3.some((s) => s.where.startsWith('Maat 4') && s.lit.join(' ') === '4:1' && s.cur === 'n18') && t3.some((s) => s.where.startsWith('Maat 4') && s.lit.join(' ') === '4:3' && s.cur === 'n19'), 'rust: de noten vóór en na de rust lichten op tel 1 en 3')
await page.evaluate(() => { const s = document.querySelector('#piece'); s.value = '095-melodie-van-de-taiga'; s.dispatchEvent(new Event('change')) })
await page.waitForFunction(() => document.querySelectorAll('#score g.mRest').length > 0)
await setSource('track')
await page.click('#play')
const t4 = await sample(11000)
await page.click('#play')
console.log(t4.map((s) => `${s.where || '-'} | ${s.count ?? ''} | ${s.cur}`).join('\n'))
check(t4.some((s) => s.where === 'Intro 1' && s.cur === 'r0n0') && t4.some((s) => s.where === 'Intro 2' && s.cur === 'r1n0'), 'rust: de intro-rustmaten van de taiga lichten maat voor maat op')
check(t4.some((s) => s.count === '[1] 2 3 1 2 3'), 'taiga (geen opmaat): aftellen blijft "Tel 1 2 3 1 2 3" (de tikken van de track)')

// layer off, and "&" switches it on again
await page.$eval('#lOffbeats', (e) => e.checked && e.click()); await page.$eval('#lBeats', (e) => e.checked && e.click())
await page.waitForTimeout(200)
check((await page.$$('#score g.beatlayer')).length === 0, 'telling uit: geen laag')
await page.$eval('#lOffbeats', (e) => e.checked || e.click())
await page.waitForTimeout(200)
const andMarks = await page.$$('#score g.beatlayer .bt.ob')
check((await page.$$('#score g.beatlayer')).length === 1 && andMarks.length > 0, 'laag Tellen staat in de rij Lagen; "met &" zet hem aan met halve tellen')
check(andMarks.length > 0 && (await page.evaluate(() => [...document.querySelectorAll('#score g.beatlayer .bt.ob text')].every((t) => t.textContent === '&'))), '"met &": de halve tellen tonen een "&", geen streepje')

// a measure number never touches the volta above its measure (Carmen maat 8 and 9 start a volta)
const touch = await page.evaluate(() => [...document.querySelectorAll('#score g.mnumlayer g.mn')].filter((g) => { const r = g.querySelector('rect').getBoundingClientRect(); return [...document.querySelectorAll('#score g.voltaBracket')].some(v => { const b = v.getBoundingClientRect(); return Math.abs(b.left - r.left) < 60 && r.top < b.bottom - 1 }) }).map(g => g.dataset.m))
check(touch.length === 0, `maatnummer overlapt het voltateken niet${touch.length ? ` (maat ${touch.join(', ')})` : ''}`)
await page.evaluate(() => { const s = document.querySelector('#piece'); s.value = '094-melodie-van-carmen'; s.dispatchEvent(new Event('change')) }); await page.waitForFunction(() => document.querySelectorAll('#score g.voltaBracket').length > 0)
await page.waitForTimeout(300)
const touchSize = await page.evaluate(() => [8, 9].map(mi => Math.round(document.querySelector(`#score g.mnumlayer g.mn[data-m="${mi}"] text`).getBoundingClientRect().height)))
console.log('   maatnummer bij een volta (hoogte in px, maat 8 en 9):', touchSize.join(' en '))
await page.evaluate(() => { const s = document.querySelector('#piece'); s.value = '095-melodie-van-de-taiga'; s.dispatchEvent(new Event('change')) }); await page.waitForFunction(() => document.querySelectorAll('#score g.mRest').length > 0)

// measure numbers are a layer too
await page.$eval('#lNums', (e) => e.checked && e.click()); await page.waitForTimeout(250)
check((await page.$$('#score g.mnumlayer')).length === 0, 'laag Maatnummers uit: geen nummers boven de notenbalk')
await page.$eval('#lNums', (e) => e.checked || e.click()); await page.waitForTimeout(250)
check((await page.$$('#score g.mnumlayer g.mn')).length > 0, 'laag Maatnummers aan: de nummers staan er weer')

// the staff stays where it is when Tellen is switched on or off
const staffTop = () => page.evaluate(() => Math.round(document.querySelector('#score g.measure').getBoundingClientRect().top))
const topOn = await staffTop()
await page.$eval('#lBeats', (e) => e.checked && e.click()); await page.waitForTimeout(250)
const topOff = await staffTop()
await page.$eval('#lBeats', (e) => e.checked || e.click()); await page.waitForTimeout(250)
// (up to 3 px difference is the score itself: with Tellen on the intro rests are spread over separate measures)
check(Math.abs(topOn - topOff) <= 3 && Math.abs((await staffTop()) - topOn) <= 3, `Tellen aan en uit: de notenbalk blijft op dezelfde hoogte (${topOn} / ${topOff})`)

// rhythm layer: its written count "1 & 2 &" makes way for the markers, so the count is not there twice
await page.$eval('#lRhythm', (e) => e.checked || e.click()); await page.waitForTimeout(250)
const doubled = await page.evaluate(() => [document.querySelectorAll('#score g.syl').length, document.querySelectorAll('#score g.beatlayer .bt.ob text').length])
check(doubled[0] === 0 && doubled[1] > 0, 'ritmelaag met Tellen: de telling staat één keer ("&" als markering, geen tekst onder de noten)')
await page.$eval('#lRhythm', (e) => e.checked && e.click()); await page.$eval('#lOffbeats', (e) => e.checked && e.click()); await page.waitForTimeout(250)

// measure numbers sit above the staff, on the place of each measure (also with Tellen off)
const numbers = () => page.evaluate(() => [...document.querySelectorAll('#score g.mnumlayer g.mn')].map((g) => `${g.dataset.m}=${g.querySelector('text').textContent}`).join(' '))
// (the taiga is loaded here: "i" for its four intro measures, then 1, 2, ...)
const pieceNow = await page.evaluate((id) => fetch(`content/deel1/${id}.json`).then((r) => r.json()), await page.inputValue('#piece'))
const wantNumbers = pieceNow.measures.map((m, i) => `${i}=${m.intro ? 'i' : m.number}`).join(' ')
await page.$eval('#lBeats', (e) => e.checked && e.click()); await page.waitForTimeout(250)
const numsOff = await numbers()
// with Tellen off the intro rests are one multi-rest sign, so only its first measure is drawn
const wantMap = new Map(pieceNow.measures.map((m, i) => [String(i), m.intro ? 'i' : m.number]))
const drawn = await page.$$('#score g.measure')
check(
  drawn.length > 0 && numsOff.split(' ').length === drawn.length && numsOff.split(' ').every((e) => wantMap.get(e.split('=')[0]) === e.split('=')[1]),
  `maatnummers boven de notenbalk, ook met Tellen uit ("i" voor de intro-maten)${numsOff.split(' ').every((e) => wantMap.get(e.split('=')[0]) === e.split('=')[1]) ? '' : `: got ${numsOff}`}`,
)
check(await page.evaluate(() => { const n = document.querySelector('#score g.mnumlayer g.mn[data-m="5"]').getBoundingClientRect(); const s = document.querySelector('#score g.measure#m5 g.staff').getBoundingClientRect(); return n.right > s.left && n.left < s.left + 80 && n.bottom <= s.top + 3 }), 'maatnummer staat boven het begin van zijn maat')
await page.$eval('#lBeats', (e) => e.checked || e.click()); await page.waitForTimeout(250)
// the number of the measure being played lights up
await setSource('none')
const kT5 = await page.evaluate(() => fetch('content/deel1/095-melodie-van-de-taiga.json').then((r) => r.json()).then((p) => p.playOrder.indexOf(5)))
await page.click(`#strip .box[data-k="${kT5}"]`); await page.click(`#strip .box[data-k="${kT5}"]`)
await page.click('#play')
const t5 = await sample(7000)
await page.click('#play')
// (while counting in, the beats of the measure before the phrase light up: that is the count-in)
const playing = t5.filter((s) => !s.where.startsWith('Aftellen') && s.where !== '')
check(playing.length > 0 && playing.every((s) => s.num === '5' && s.where.startsWith('Maat 2')), 'het nummer van de maat die speelt licht op (maat 5 van de taiga is maat 2)')
// fingering is a layer too: "Vingers: uit" removes every fingering
await page.$eval('#lFing button[data-v="off"]', (e) => e.click()); await page.waitForTimeout(250)
check((await page.$$('#score g.fing')).length === 0, 'laag Vingers: "uit" verwijdert alle vingerzettingen')
await page.$eval('#lFing button[data-v="special"]', (e) => e.click()); await page.waitForTimeout(250)
check((await page.$$('#score g.fing')).length > 0, 'laag Vingers: "moeilijke" toont ze weer')

// phone
await page.setViewportSize({ width: 412, height: 915 })
await page.evaluate(() => void 0)
await page.$eval('#lBeats', (e) => e.checked || e.click())
await page.waitForTimeout(400)
await page.screenshot({ path: `${out}/41-beats-phone.png` })

console.log(logs.join('\n') || 'geen paginafouten')
await browser.close()
if (fails.length || logs.length) { console.log(`\n${fails.length} gefaald`); process.exit(1) }
