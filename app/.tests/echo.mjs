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
const echo = async (track) => { await p.click('.tabs button[data-view="practice"]'); await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`); await p.click(`#qResults [data-id="echo-${track}"]`); await p.waitForTimeout(600) }
await echo(86)
ok(/86/.test(await p.textContent('#pickLes')) && await p.$eval('#echoPane', (e) => getComputedStyle(e).display !== 'none'), 'les 17: echo-oefening met track 86')
const st = await p.evaluate(async () => (await fetch('audio/deel1/track86.mp3', { method: 'HEAD' })).status)
ok(st === 200, 'de track is er')
// written out in notes: the whole control bar, the groups too (the notes are hidden: echoscore.mjs)
ok(await p.$eval('#controls .groups', (e) => getComputedStyle(e).display !== 'none') && await p.$eval('#controls .src', (e) => getComputedStyle(e).display !== 'none'), 'bedieningsbalk met alle groepjes')
const tones = await p.$$eval('.echo .etone b', (e) => e.map((x) => x.textContent))
ok(tones.join(' ') === 're mi♭ fa sol la si♭', `tonen: ${tones.join(' ')}`)
await p.click('.echo .eq[data-q="time"] button[data-v="4/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('bad')), 'fout antwoord: nog eens luisteren')
await p.click('.echo .eq[data-q="time"] button[data-v="3/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('ok')), '3/4 is juist')
await p.click('.echo .eq[data-q="pickup"] button[data-v="ja"]')
ok(await p.$eval('.echo .eq[data-q="pickup"] .res', (r) => r.textContent === 'Juist!'), 'opmaat ja is juist')
// slower and faster like a piece
const t0 = await p.textContent('#tempoVal')
await p.click('#tempoDown')
ok(await p.textContent('#tempoVal') !== t0, `tempo: ${t0} -> ${await p.textContent('#tempoVal')}`)
await p.click('#tempoUp')
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/echo.png', fullPage: false, clip: await p.$eval('#view-practice', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x - 10, y: r.y - 50, width: r.width + 20, height: r.height + 60 } }) })
await echo(89)
ok(/89/.test(await p.textContent('#pickLes')) && (await p.$$eval('#score g.note', (n) => n.length)) > 40, 'les 18: echo 89 met noten')
await echo(93)
ok(/93/.test(await p.textContent('#pickLes')) && (await p.$$eval('#echoPane .echo .etone', (e) => e.length)) === 7, 'les 19: echo met track 93 en 7 tonen')
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`)
ok(!(await p.$('#qResults [data-id="echo-83"]')), 'les 16: geen echo (track 83 nog niet nagekeken)')
await p.keyboard.press('Escape')
await p.evaluate((v) => v ? localStorage.setItem('hls:last', v) : localStorage.removeItem('hls:last'), lastBefore)
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
