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
  await page.setChecked('#srcTrack', v === 'track' || v === 'both')
  await page.setChecked('#srcSynth', v === 'synth' || v === 'both')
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
await page.evaluate(() => { localStorage.removeItem('hls:settings'); document.querySelector('#controls').classList.remove('collapsed') })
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
await setSource('none'); await page.click('#barClick'); await page.click('#play')
const silent = await sample(9000); await page.click('#play'); await page.click('#barClick')
const adv = silent.filter((x) => x.strip !== '')
check(adv.length > 2, 'beide uit = stil (enkel metronoom): de tijd loopt en de balk schrijdt op')

// a strip box tap starts a custom phrase
await page.click('#strip .box[data-k="5"]')
const framed = await page.evaluate(() => document.querySelectorAll('#score rect.taprect').length)
await page.click('#strip .box[data-k="7"]')
const chip = await page.textContent('#phraseList .chip.on')
check(framed === 1 && chip.includes('maat 5'), `tik op de balk: eigen zin (${chip.trim()}) met kader rond de beginmaat`)

// search by title or track number
await page.fill('#q', 'taiga'); await page.waitForTimeout(200)
const byTitle = await page.$$eval('#qResults button', (b) => b.map((x) => x.textContent))
check(byTitle.length === 1 && byTitle[0].includes('Melodie van de taiga'), `zoeken op "taiga" vindt ${byTitle[0]}`)
await page.fill('#q', 'MElodie van de'); await page.waitForTimeout(200)
const byName = await page.$$eval('#qResults button', (b) => b.map((x) => x.textContent))
check(byName.length === 1 && byName[0].includes('taiga'), `zoeken op "MElodie van de" (hoofdletters tellen niet) vindt de taiga`)
await page.fill('#q', '95'); await page.keyboard.press('Enter'); await page.waitForSelector('#score g.mRest'); await page.waitForTimeout(300)
const opened = await page.evaluate(() => ({ sel: document.querySelector('#piece').value, q: document.querySelector('#q').value, hidden: document.querySelector('#qResults').hidden }))
check(opened.sel === '095-melodie-van-de-taiga' && opened.q === '' && opened.hidden, `zoeken op "95" + Enter opent de taiga (${opened.sel})`)
await page.fill('#q', 'zzzz'); await page.waitForTimeout(200)
check((await page.textContent('#qResults')).includes('Geen stuk gevonden'), 'zoeken op iets onbekends meldt "Geen stuk gevonden"')
await page.fill('#q', '83'); await page.waitForTimeout(200); await page.click('#qResults button'); await page.waitForTimeout(1200)
check((await page.inputValue('#piece')) === '083-hittegolf', 'tik op een resultaat opent dat stuk')

console.log(logs.join('\n') || 'geen paginafouten')
await browser.close()
if (fails.length || logs.length) { console.log(`\n${fails.length} gefaald`); process.exit(1) }
