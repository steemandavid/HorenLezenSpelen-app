// Verloop (SPEC §4.6): blocks of the piece above the strip (tap = play from there) and numbered jump badges on the score.
import { chromium } from 'playwright'
const B = 'http://localhost:5180/'
let fails = 0
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++ }
const br = await chromium.launch()
const p = await br.newPage({ viewport: { width: 1280, height: 860 } })
const errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.goto(B + '?view=practice'); await p.waitForSelector('#score svg')
await p.evaluate(() => localStorage.removeItem('hls:settings')); await p.reload(); await p.waitForSelector('#score svg')
const open = async (id) => { await p.selectOption('#piece', id); await p.waitForTimeout(900) }
const blocks = () => p.$$eval('#flow .fb', (b) => b.map((x) => `${x.querySelector('b').textContent} ${x.querySelector('small').textContent}`))
await open('095-melodie-van-de-taiga')
const tb = await blocks()
ok(tb.join(' | ') === 'Intro i | A 1–8 | A′ 1–7 | B 9–17 | B′ 10–17 | A′ 1–7 | C 18–20', `taiga: ${tb.join(' | ')}`)
const arrows = await p.$$eval('#flow .fa', (a) => a.map((x) => x.textContent.trim()))
console.log('     pijlen:', arrows.join('  '))
ok(arrows.some((a) => /D\.[CS]\./.test(a)), 'D.C. of D.S. tussen de blokken')
const badges = await p.$$eval('#score g.jumplayer g.jb text', (t) => t.map((x) => x.textContent))
ok(badges.length >= 6 && badges.includes('▸1'), `sprongbadges: ${badges.join(' ')}`)
await p.screenshot({ path: '/tmp/claude-1000/s/791407600311/scratchpad/v/flow-taiga.png' })
// tap the block B: plays from measure 9
await p.$eval('#srcSynth', (e) => e.checked || e.click()); await p.$eval('#srcTrack', (e) => !e.checked || e.click())
await p.click('#flow .fb:nth-of-type(4)'); await p.waitForTimeout(1800)
const curNum = await p.$eval('#score g.mnumlayer g.cur', (g) => g.textContent).catch(() => '')
ok(['9', '10'].includes(curNum) && await p.$eval('#flow .fb:nth-of-type(4)', (b) => b.classList.contains('cur')), `blok B: speelt vanaf maat 9 (nu maat ${curNum}), blok licht op`)
await p.click('#play')
// a piece without repeats: no schema, no badges
await open('p44-2-het-mannetje-met-de-posthoorn')
ok(await p.$eval('#flow', (e) => e.hidden) && !(await p.$('#score g.jumplayer')), 'zonder herhaling: geen verloop')
// layer off
await open('085-nacht-in-afrika')
ok((await blocks()).join(' | ') === 'A 1–8 | A′ 1–4 | B 9–12', `nacht in afrika: ${(await blocks()).join(' | ')}`)
await p.click('.chip[data-pop="weerg"]'); await p.click('label:has(#lFlow)'); await p.keyboard.press('Escape'); await p.waitForTimeout(700)
ok(await p.$eval('#flow', (e) => e.hidden) && !(await p.$('#score g.jumplayer')), 'Verloop uit: schema en badges weg')
ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hls:settings')).layers.flow) === false, 'keuze bewaard')
await p.click('.chip[data-pop="weerg"]'); await p.click('label:has(#lFlow)'); await p.keyboard.press('Escape')
ok(!errs.length, errs.join('; ') || 'geen paginafouten')
await br.close(); process.exit(fails ? 1 : 0)
