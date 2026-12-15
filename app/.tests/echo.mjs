// Echo exercise in the Les tab (SPEC §4.11): track, tones used, the book's two questions.
import { chromium } from 'playwright'
const URL = process.env.APP_URL || 'http://localhost:5180/'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 900 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto(URL + '?view=lesson'); await p.waitForSelector('#lesSel')
const les = async (n) => { await p.selectOption('#lesSel', String(n)); await p.waitForTimeout(600) }
await les(17)
ok(/Echo-oefening\s*track 86/.test(await p.textContent('#view-lesson')), 'les 17: echo-oefening met track 86')
const src = await p.$eval('.echo audio', (a) => a.getAttribute('src'))
ok(src === 'audio/deel1/track86.mp3', `track: ${src}`)
const st = await p.evaluate(async (s) => (await fetch(s, { method: 'HEAD' })).status, src)
ok(st === 200, 'de track is er')
const tones = await p.$$eval('.echo .etone b', (e) => e.map((x) => x.textContent))
ok(tones.join(' ') === 're mi♭ fa sol la si♭', `tonen: ${tones.join(' ')}`)
await p.click('.echo .eq[data-q="time"] button[data-v="4/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('bad')), 'fout antwoord: nog eens luisteren')
await p.click('.echo .eq[data-q="time"] button[data-v="3/4"]')
ok(await p.$eval('.echo .eq[data-q="time"] .res', (r) => r.classList.contains('ok')), '3/4 is juist')
await p.click('.echo .eq[data-q="pickup"] button[data-v="ja"]')
ok(await p.$eval('.echo .eq[data-q="pickup"] .res', (r) => r.textContent === 'Juist!'), 'opmaat ja is juist')
// the audio plays
const played = await p.evaluate(async () => { const a = document.querySelector('.echo audio'); a.muted = true; await a.play(); await new Promise((r) => setTimeout(r, 1200)); const t = a.currentTime; a.pause(); return t })
ok(played > 0.5, `de track speelt (${played.toFixed(1)} s)`)
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/echo.png', fullPage: false, clip: await p.$eval('.echo', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x - 10, y: r.y - 50, width: r.width + 20, height: r.height + 60 } }) })
await les(19)
ok(/track 93/.test(await p.textContent('#view-lesson')) && (await p.$$eval('.echo .etone', (e) => e.length)) === 7, 'les 19: echo met track 93 en 7 tonen')
await les(16)
ok(!(await p.$('.echo')), 'les 16: geen echo (track 83 nog niet nagekeken)')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
