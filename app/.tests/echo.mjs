// Echo exercise (SPEC §4.11), chosen in the piece list: track, tones used, the book's two questions.
// Not in the Les tab any more (wish of David, 2026-12-16).
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 900 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=lesson'); await p.waitForSelector('#lesSel')
const les = async (n) => { await p.selectOption('#lesSel', String(n)); await p.waitForTimeout(600) }
await les(17)
ok(!(await p.$('#view-lesson .echo')) && !/Echo-oefening/.test(await p.textContent('#view-lesson')), 'tabblad Les: geen echo-oefening meer')
const lastBefore = await p.evaluate(() => localStorage.getItem('hls:last'))
const echo = async (track) => { await p.click('.tabs button[data-view="practice"]'); await p.click('#pickBtn'); await p.click(`#qResults [data-id="echo-${track}"]`); await p.waitForTimeout(600) }
await echo(86)
ok(/track 86/.test(await p.textContent('#echoPane')), 'les 17: echo-oefening met track 86')
const st = await p.evaluate(async () => (await fetch('audio/deel1/track86.mp3', { method: 'HEAD' })).status)
ok(st === 200, 'de track is er')
// the controls of the practice screen: play, tempo, repeat (no groups: there is no score)
ok(await p.$eval('#controls', (e) => getComputedStyle(e).display !== 'none') && await p.$eval('#controls .groups', (e) => getComputedStyle(e).display === 'none') && await p.$eval('#controls .src', (e) => getComputedStyle(e).display === 'none'), 'bedieningsbalk: afspelen, tempo, herhalen')
const tones = await p.$$eval('.echo .etone b', (e) => e.map((x) => x.textContent))
ok(tones.join(' ') === 're mi♭ fa sol la si♭', `tonen: ${tones.join(' ')}`)
await p.click('.echo .eq[data-q="time"] button[data-v="4/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('bad')), 'fout antwoord: nog eens luisteren')
await p.click('.echo .eq[data-q="time"] button[data-v="3/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('ok')), '3/4 is juist')
await p.click('.echo .eq[data-q="pickup"] button[data-v="ja"]')
ok(await p.$eval('.echo .eq[data-q="pickup"] .res', (r) => r.textContent === 'Juist!'), 'opmaat ja is juist')
// the track plays with the play button, slower with −
await p.click('#tempoDown'); await p.click('#tempoDown')
ok(/90%/.test(await p.textContent('#tempoVal')), `tempo: ${await p.textContent('#tempoVal')}`)
await p.click('#play'); await p.waitForTimeout(2500)
const t1 = await p.textContent('#echoTime')
ok(await p.$eval('#play', (b) => b.classList.contains('on')) && /^0:0[1-3] \//.test(t1), `de track speelt (${t1})`)
await p.click('#play'); await p.waitForTimeout(300)
ok(!(await p.$eval('#play', (b) => b.classList.contains('on'))), 'stop')
await p.$eval('#echoPos', (e) => { e.value = '500'; e.dispatchEvent(new Event('input')) }); await p.waitForTimeout(400)
ok(!/^0:0/.test(await p.textContent('#echoTime')), `verspringen in de track (${await p.textContent('#echoTime')})`)
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/echo.png', fullPage: false, clip: await p.$eval('#view-practice', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x - 10, y: r.y - 50, width: r.width + 20, height: r.height + 60 } }) })
await echo(93)
ok(/track 93/.test(await p.textContent('#echoPane')) && (await p.$$eval('#echoPane .echo .etone', (e) => e.length)) === 7, 'les 19: echo met track 93 en 7 tonen')
await p.click('#pickBtn')
ok(!(await p.$('#qResults [data-id="echo-83"]')), 'les 16: geen echo (track 83 nog niet nagekeken)')
await p.keyboard.press('Escape')
await p.evaluate((v) => v ? localStorage.setItem('hls:last', v) : localStorage.removeItem('hls:last'), lastBefore)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
