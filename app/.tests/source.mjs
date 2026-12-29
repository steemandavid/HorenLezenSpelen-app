// Two switches for what sounds (book track, generated trumpet, both, neither) and the strip with the
// measure numbers of the play order. Run against the dev server: node .tests/source.mjs
import { chromium } from 'playwright'
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const logs = []
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message))
const fails = []
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? 'ok   ' : 'FAIL ') + msg) }
const setSource = async (v) => {
  await page.$eval('#srcTrack', (e, v) => e.checked !== v && e.click(), v === 'track' || v === 'both')
  await page.$eval('#srcSynth', (e, v) => e.checked !== v && e.click(), v === 'synth' || v === 'both')
}
const sample = async (ms) => {
  const seen = []
  const until = Date.now() + ms
  while (Date.now() < until) {
    const s = await page.evaluate(() => ({
      where: document.querySelector('#where').textContent,
      cur: document.querySelector('#score g.note.current, #score g.rest.current, #score g.mrest.current')?.id ?? document.querySelector('#score g.mRest.current')?.id ?? '',
      strip: document.querySelector('#strip .box.cur')?.textContent ?? '',
      boxes: document.querySelectorAll('#strip .box').length,
    }))
    const key = JSON.stringify(s)
    if (seen[seen.length - 1]?.key !== key) seen.push({ key, s })
  }
  return seen.map((x) => x.s)
}

await page.goto('http://localhost:5180/?view=practice')
await page.waitForSelector('#score svg')
await page.evaluate(() => { localStorage.removeItem('hls:settings'); void 0 })
await page.reload(); await page.waitForSelector('#score svg g.beatlayer'); await page.selectOption('#piece', '094-melodie-van-carmen'); await page.waitForSelector('#score g.voltaBracket'); await page.waitForTimeout(400)
let s = await page.evaluate(() => ({ track: document.querySelector('#srcTrack').checked, synth: document.querySelector('#srcSynth').checked, boxes: document.querySelectorAll('#strip .box').length, stil: !!document.querySelector('#source') }))
check(s.track && !s.synth && !s.stil, 'twee schakelaars Boek-track en Trompet (Stil is weg); standaard enkel Boek-track aan')
check(s.boxes === 17, `de balk met de maattelling staat er weer (${s.boxes} vakjes bij Carmen)`)

// both on: the book track and the generated trumpet together; the cursor follows the track
await setSource('both'); await page.click('#play')
const both = await sample(11000); await page.click('#play')
console.log(both.map((x) => `${x.where || '-'} | noot ${x.cur || '-'} | balk ${x.strip || '-'}`).join('\n'))
const playing = both.filter((x) => x.where.startsWith('Maat'))
check(playing.length > 1 && playing.some((x) => x.cur.startsWith('n')), 'Boek-track + Trompet samen: de cursor loopt mee met de track en de noten lichten op')
check(playing.every((x) => x.strip !== ''), 'de balk toont de maat die speelt')
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hls:settings')).opts.source)
check(stored === 'both', 'de keuze "beide" wordt bewaard')

// both off = silent, metronome only: time still runs (the strip advances)
await setSource('none'); await page.$eval('#barClick', (e) => e.click()); await page.click('#play')
const silent = await sample(9000); await page.click('#play'); await page.$eval('#barClick', (e) => e.click())
const adv = silent.filter((x) => x.strip !== '')
check(adv.length > 2, 'beide uit = stil (enkel metronoom): de tijd loopt en de balk schrijdt op')

// a strip box tap starts a custom phrase
await page.click('#strip .box[data-k="5"]')
const framed = await page.evaluate(() => document.querySelectorAll('#score rect.taprect').length)
await page.click('#strip .box[data-k="7"]')
const chip = await page.textContent('#phraseList .pchip.on')
check(framed === 1 && chip.includes('maat 5'), `tik op de balk: eigen zin (${chip.trim()}) met kader rond de beginmaat`)
// count-in: an own phrase follows the setting (wish of David, 2026-12-16), and so does the whole piece
await page.$eval('#countIn', (e) => e.checked || e.click())
check(await page.isChecked('#countIn'), 'eigen zin: aftellen aan zoals ingesteld')
await page.click('.chip[data-pop="zin"]'); await page.click('#phraseList .pchip[data-key="all"]')
check(await page.isChecked('#countIn'), 'hele stuk: aftellen blijft aan')
await page.$eval('#countIn', (e) => e.checked && e.click())  // off
await page.click('#strip .box[data-k="5"]'); await page.click('#strip .box[data-k="7"]')
check(!(await page.isChecked('#countIn')), 'eigen zin: aftellen blijft uit, zoals ingesteld')
await page.click('.chip[data-pop="zin"]'); await page.click('#phraseList .pchip[data-key="all"]')
check(!(await page.isChecked('#countIn')), 'hele stuk: aftellen blijft uit')
await page.$eval('#countIn', (e) => e.checked || e.click())
await page.click('.chip[data-pop="zin"]') // close

// the piece list opens without a keyboard (no text field), with the pieces per lesson
await page.click('#pickBtn'); await page.waitForTimeout(150)
const list = await page.evaluate(() => ({ field: !document.querySelector('#qRow').hidden, items: document.querySelectorAll('#qResults .it').length, focus: document.activeElement?.id }))
check(!list.field && list.items > 3 && list.focus !== 'q', `keuzelijst zonder zoekveld/toetsenbord (${list.items} stukken)`)
await page.click('#pickBtn')
// search (magnifier) by title or track number
await page.click('#searchBtn'); await page.waitForTimeout(100)
check(await page.evaluate(() => document.activeElement?.id === 'q'), 'vergrootglas opent het zoekveld')
await page.fill('#q', 'taiga'); await page.waitForTimeout(200)
const byTitle = await page.$$eval('#qResults .it', (b) => b.map((x) => x.textContent))
check(byTitle.length === 1 && byTitle[0].includes('Melodie van de taiga'), `zoeken op "taiga" vindt ${byTitle[0]}`)
await page.fill('#q', 'MElodie van de'); await page.waitForTimeout(200)
const byName = await page.$$eval('#qResults .it', (b) => b.map((x) => x.textContent))
check(byName.length === 1 && byName[0].includes('taiga'), `zoeken op "MElodie van de" (hoofdletters tellen niet) vindt de taiga`)
await page.fill('#q', '95'); await page.keyboard.press('Enter'); await page.waitForSelector('#score g.mRest'); await page.waitForTimeout(300)
const opened = await page.evaluate(() => ({ sel: document.querySelector('#piece').value, q: document.querySelector('#q').value, hidden: document.querySelector('#pickList').hidden, title: document.querySelector('#pickTitle').textContent }))
check(opened.sel === '095-melodie-van-de-taiga' && opened.q === '' && opened.hidden && opened.title.includes('taiga'), `zoeken op "95" + Enter opent de taiga (${opened.sel})`)
await page.click('#searchBtn'); await page.fill('#q', 'zzzz'); await page.waitForTimeout(200)
check((await page.textContent('#qResults')).includes('Geen stuk gevonden'), 'zoeken op iets onbekends meldt "Geen stuk gevonden"')
await page.fill('#q', 'hittegolf'); await page.waitForTimeout(200); await page.click('#qResults .it'); await page.waitForTimeout(1200)
check((await page.inputValue('#piece')) === '083-hittegolf', 'tik op een resultaat opent dat stuk')
// status per piece: set by hand, shown in the list
await page.click('#statusBtn'); await page.click('#pop-status .stsel button[data-v="2"]')
check((await page.textContent('#statusBtn')).includes('Aanleren'), 'status zetten: Aanleren')
await page.click('#pickBtn'); await page.click('#pickFilt button[data-v="2"]'); await page.waitForTimeout(100)
const filtered = await page.$$eval('#qResults .it', (b) => b.map((x) => x.dataset.id))
check(filtered.length === 1 && filtered[0] === '083-hittegolf', `filter op Aanleren toont enkel dat stuk (${filtered.join(',')})`)
await page.click('#pickFilt button[data-v="-1"]'); await page.click('#pickBtn')
await page.click('#statusBtn'); await page.click('#pop-status .stsel button[data-v="0"]')

console.log(logs.join('\n') || 'geen paginafouten')
await browser.close()
if (fails.length || logs.length) { console.log(`\n${fails.length} gefaald`); process.exit(1) }
