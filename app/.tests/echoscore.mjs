// Echo written out in notes: opens as a piece with the book track, the notes hidden until asked.
import { chromium } from 'playwright'
const B = process.env.B ?? 'http://localhost:5180/'
let fails = 0
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++ }
const br = await chromium.launch()
const p = await br.newPage({ viewport: { width: 1180, height: 820 } })
const errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.goto(B + '?view=practice'); await p.waitForSelector('#score svg')
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`)
const items = await p.$$eval('#qResults .it', (b) => b.map((x) => x.textContent))
ok(items.filter((t) => /Echo-oefening/.test(t) && /^86/.test(t.replace(/^\s+/, ''))).length === 1, 'echo 86 één keer in de lijst (niet ook als stuk)')
await p.click('#qResults .it[data-id="echo-86"]'); await p.waitForTimeout(1200)
ok(await p.$eval('#score', (e) => getComputedStyle(e).display !== 'none') && await p.$$eval('#score g.note', (n) => n.length) > 30, 'partituur aanwezig')
ok(await p.$eval('#score', (e) => e.classList.contains('hidenotes')) && await p.$eval('#score g.note', (e) => getComputedStyle(e).visibility === 'hidden'), 'noten verborgen')
ok(await p.$eval('#controls .groups', (e) => getComputedStyle(e).display !== 'none') && await p.$eval('#srcTrack', (e) => e.offsetParent !== null), 'groepjes en boek-track zichtbaar')
ok(await p.$$eval('#echoPane .etone', (b) => b.length) === 6 && await p.$eval('#echoPane', (e) => getComputedStyle(e).display !== 'none'), 'vragen boven de partituur')
ok(/Echo-oefening/.test(await p.textContent('#pickTitle')), 'titel Echo-oefening')
ok(await p.$eval('#srcTrack', (e) => e.checked && !e.disabled), 'boek-track staat aan')
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/echohidden.png' })
await p.click('#tempoDown')
ok(/95|♩/.test(await p.textContent('#tempoVal')), `tempo zoals bij stukken: ${await p.textContent('#tempoVal')}`)
await p.click('#tempoUp')
await p.click('#revealBtn')
ok(await p.$eval('#score g.note', (e) => getComputedStyle(e).visibility !== 'hidden') && /Verberg/.test(await p.textContent('#revealBtn')), 'toon de noten')
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/echoscore.png' })
await p.click('#revealBtn')
await p.click('#play'); await p.waitForTimeout(1500)
ok(await p.evaluate(() => document.querySelectorAll('#score .current').length > 0 || document.querySelector('#play.on') !== null), 'afspelen met cursor')
await p.click('#play')
// back to a normal piece
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`); await p.click('#qResults .it[data-id="p44-1-tussen-de-wolga-en-de-lena"]'); await p.waitForTimeout(800)
ok(!(await p.$eval('#score', (e) => e.classList.contains('hidenotes'))) && await p.$eval('#echoPane', (e) => getComputedStyle(e).display === 'none'), 'gewoon stuk: noten zichtbaar, geen vragen')
// reload remembers the echo
await p.click('#pickBtn'); for (const l of [17, 18, 19]) if (!(await p.$(`#lesh-${l}.open`))) await p.click(`#lesh-${l}`); await p.click('#qResults .it[data-id="echo-86"]'); await p.waitForTimeout(800)
await p.reload(); await p.waitForSelector('#score svg'); await p.waitForTimeout(1200)
ok(/Echo-oefening/.test(await p.textContent('#pickTitle')) && await p.$eval('#score', (e) => e.classList.contains('hidenotes')), 'na herladen weer de echo')
ok(!errs.length, errs.join('; ') || 'geen paginafouten')
await br.close(); process.exit(fails ? 1 : 0)
