// Solo editor (SPEC §4.16) against the dev server: tapping notes into the solo measures of a piece.
import { chromium } from 'playwright'
const SHOTS = process.env.SHOTS
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
p.on('dialog', (d) => d.accept())
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
const open = async (id) => { await p.evaluate((id) => { const s = document.querySelector('#piece'); s.value = id; s.dispatchEvent(new Event('change')) }, id); await p.waitForTimeout(900) }
await p.goto('http://localhost:5180/?view=practice'); await p.waitForSelector('#score svg g.beatlayer')
await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('hls:solo:')) localStorage.removeItem(k) })
await open('095-melodie-van-de-taiga')
ok(await p.$eval('#soloChip', (e) => e.hidden), 'stuk zonder solomaten: geen knop Solo')
await open('097-power-zone')
ok(!(await p.$eval('#soloChip', (e) => e.hidden)), 'Power Zone: knop Solo')
await p.click('#soloChip'); await p.waitForTimeout(500)
ok(await p.$eval('#soloBar', (e) => !e.hidden), 'bewerkbalk open')
ok((await p.$$('#score rect.fillrect')).length === 15, '15 solomaten gemarkeerd')
ok((await p.textContent('#soloToneList')).trim() === 'do mi♭ fa sol si♭ do', `tonen uit het boek: ${await p.textContent('#soloToneList')}`)
// client position of a staff place (dia: C4 = 28, G4 = 32) at a fraction of the measure
const at = (mi, f, dia) => p.evaluate(([mi, f, dia]) => {
  const m = document.querySelector(`#score g.measure#m${mi}`)
  const ls = [...m.querySelectorAll('g.staff > path')].map((q) => /^M\s*([-\d.]+)\s+([-\d.]+)\s*L\s*([-\d.]+)/.exec(q.getAttribute('d'))).map((x) => ({ x0: +x[1], y: +x[2], x1: +x[3] })).sort((a, b) => a.y - b.y)
  let x0 = ls[0].x0
  m.querySelectorAll('g.clef, g.keySig, g.meterSig').forEach((g) => { const bb = g.getBBox(); x0 = Math.max(x0, bb.x + bb.width) })
  const sp = ls[1].y - ls[0].y
  const pt = new DOMPoint(x0 + sp * 0.5 + f * (ls[0].x1 - x0 - sp), ls[0].y + (38 - dia) * sp / 2).matrixTransform(m.getScreenCTM())
  return [pt.x, pt.y]
}, [mi, f, dia])
const tapAt = async (mi, f, dia) => { const [x, y] = await at(mi, f, dia); await p.mouse.click(x, y); await p.waitForTimeout(350) }
const solo = () => p.evaluate(() => JSON.parse(localStorage.getItem('hls:solo:097-power-zone') || '{}'))
await tapAt(10, 0.02, 32) // G4 at the start of measure 10 (index 10)
let s = await solo()
ok(s[10]?.length === 1 && s[10][0].s === 'G' && s[10][0].o === 4 && s[10][0].d === 4 && s[10][0].p === 0, `tik op sol: kwartnoot sol4 op tel 1 (${JSON.stringify(s[10])})`)
ok((await p.$$('#score g.measure#m10 g.note')).length === 1, 'de noot staat in de partituur')
ok(await p.$eval('#score g.measure#m10 g.note', (e) => e.classList.contains('esel')), 'de nieuwe noot is gekozen (oranje)')
await tapAt(10, 0.02, 32)
s = await solo(); ok(s[10][0].d === 2, 'nog eens tikken: achtste')
await tapAt(10, 0.02, 32); await tapAt(10, 0.02, 32)
s = await solo(); ok(s[10][0].d === 16, 'zestiende en dan rond naar hele noot')
await tapAt(10, 0.02, 32)
s = await solo(); ok(s[10][0].d === 8, 'dan halve noot')
await tapAt(10, 0.75, 34) // B line on beat 3 or 4: Bb4 from the box
s = await solo(); const n2 = s[10].find((n) => n.p > 0)
ok(n2 && n2.s === 'B' && n2.a === -1 && n2.p >= 8, `tik op de si-lijn rechts: si♭4 (${JSON.stringify(n2)})`)
ok(await p.$eval('#soloHint', (e) => /si♭/.test(e.textContent) && /vrij/.test(e.textContent)), `hint: ${await p.textContent('#soloHint')}`)
// a tone not in the box: the nearest tone of the box
await tapAt(11, 0.02, 33) // A4
s = await solo(); ok(s[11]?.[0] && s[11][0].s !== 'A', `la staat niet in het kader: dichtstbijzijnde toon (${s[11]?.[0]?.s}${s[11]?.[0]?.a})`)
await p.click('#soloTones button[data-v="toonladder"]')
await tapAt(11, 0.02, 33)
s = await solo(); ok(s[11][0].s === 'A' && s[11][0].a === -1, `toonladder (mi♭ groot): la wordt la♭ (${JSON.stringify(s[11][0])})`)
await p.click('#soloTones button[data-v="boek"]')
// dot, length limit, tie, delete, undo
await tapAt(12, 0.02, 32); await tapAt(12, 0.02, 32) // eighth G4 at 0... (quarter after insert since last length = half? check below)
s = await solo(); const d12 = s[12][0].d
await p.click('#sDot'); s = await solo(); ok(s[12][0].d === d12 * 1.5, `punt: ${d12} wordt ${s[12][0].d} zestienden`)
await p.click('#sDot'); s = await solo(); ok(s[12][0].d === d12, 'punt weg')
await p.click('#sDel'); s = await solo(); ok(!s[12].length, 'noot gewist')
await p.click('#sUndo'); s = await solo(); ok(s[12].length === 1, 'ongedaan maken')
await p.click('#sRedo'); s = await solo(); ok(!s[12].length, 'opnieuw')
// a note never runs into the next one: a whole note before a note on beat 3 becomes a half note
await tapAt(13, 0.75, 32); await tapAt(13, 0.02, 30)
s = await solo(); const first = s[13].find((n) => n.p === 0)
for (let i = 0; i < 6 && first; i++) { await tapAt(13, 0.02, 30); s = await solo(); if (s[13].find((n) => n.p === 0).d === 16) break }
ok(s[13].every((n) => n.p + n.d <= 16) && !s[13].some((a) => s[13].some((b) => a !== b && a.p < b.p && a.p + a.d > b.p)), `noten overlappen nooit (${JSON.stringify(s[13])})`)
// tie over the bar line
await p.evaluate(() => localStorage.removeItem('x'))
await tapAt(14, 0.02, 32)
for (let i = 0; i < 5; i++) { s = await solo(); if (s[14][0].d === 16) break; await tapAt(14, 0.02, 32) }
await tapAt(15, 0.02, 32)
await tapAt(14, 0.05, 32) // choose the whole note of measure 14 again
await p.click('#sTie'); await p.waitForTimeout(300)
ok((await p.$$('#score g.measure#m14 g.tie, #score g.measure#m15 g.tie, #score g.tie')).length >= 1, 'overbinding over de maatstreep getekend')
// clear the measure of the chosen note
await tapAt(17, 0.02, 32); await tapAt(17, 0.6, 34)
s = await solo(); const n17 = s[17]?.length ?? 0; ok(n17 >= 1, `noten in maat 17 (${n17})`)
await p.click('#sDelM'); s = await solo()
ok(!s[17].length && (await p.$$('#score g.measure#m17 g.note')).length === 0 && s[10]?.length > 0, 'Wis maat: maat 17 leeg, andere maten blijven')
await p.click('#sUndo'); s = await solo(); ok(s[17].length === n17, 'Wis maat ongedaan maken')
// copy a measure
await tapAt(10, 0.02, 32); await p.click('#sCopy'); await tapAt(16, 0.5, 30)
s = await solo(); ok(JSON.stringify(s[16]) === JSON.stringify(s[10]), 'maat gekopieerd')
if (SHOTS) await p.screenshot({ path: `${SHOTS}/solo-edit.png` })
// example solo
await p.click('#sExample'); await p.waitForTimeout(600)
s = await solo()
const fill = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]
const box = new Set([60, 63, 65, 67, 70, 72])
const midi = (n) => 12 * (n.o + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n.s] + n.a
ok(fill.every((mi) => s[mi]?.length && s[mi].reduce((a, n) => Math.max(a, n.p + n.d), 0) <= 16), 'voorbeeld: elke solomaat heeft noten, niets te lang')
ok(fill.every((mi) => s[mi].every((n) => box.has(midi(n)))), 'voorbeeld: enkel tonen uit het kader')
ok((await p.$$('#score g.measure g.note[id^="s"]')).length === fill.reduce((a, mi) => a + s[mi].length, 0), 'voorbeeld staat volledig in de partituur')
if (SHOTS) await p.screenshot({ path: `${SHOTS}/solo-example.png` })
await p.click('#sDone'); await p.waitForTimeout(400)
ok(await p.$eval('#soloBar', (e) => e.hidden) && !(await p.$$('#score rect.fillrect')).length, 'Klaar: bewerkbalk dicht')
// play the solo: phrase measure 9 to 10 with the trumpet sound
const k9 = await p.$eval('#strip .box[title^="Maat 9"]', (e) => e.dataset.k)
await p.click(`#strip .box[data-k="${k9}"]`); await p.click(`#strip .box[data-k="${Number(k9) + 1}"]`)
await p.$eval('#srcSynth', (e) => e.checked || e.click()); await p.$eval('#srcTrack', (e) => e.checked && e.click())
await p.click('#play') // a phrase counts in first (2026-12-16): wait for the first note
await p.waitForSelector('#score g.note.current', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(500)
const cur = await p.$eval('#score g.note.current', (e) => e.id).catch(() => '')
ok(cur.startsWith('s9n') || cur.startsWith('s10n'), `afspelen: de cursor loopt over de solo (${cur})`)
await p.click('#play')
// stays after a reload
await p.reload(); await p.waitForSelector('#score svg g.beatlayer'); await open('097-power-zone')
ok((await p.$$('#score g.measure g.note[id^="s"]')).length > 15, 'na herladen: solo nog daar')
await p.click('#sDone').catch(() => {})
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
