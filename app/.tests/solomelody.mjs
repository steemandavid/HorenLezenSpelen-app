// The example solo builds on the melody of the piece (SPEC §4.16): checked over many random seeds.
import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await b.newPage(); const logs = []
p.on('pageerror', (e) => logs.push(e.message))
let fails = 0
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++ }
await p.goto('http://localhost:5180/?view=today'); await p.waitForTimeout(500)
const r = await p.evaluate(async () => {
  const S = await import('/src/solo.ts')
  const piece = await fetch('content/deel1/097-power-zone.json').then((x) => x.json())
  const tones = piece.tones.map(S.parseTone)
  const box = new Set(tones.map((t) => t.midi))
  const fill = S.fillMeasures(piece)
  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
  // the onsets of the theme (measures 1 to 4) and its motif do si♭ sol si♭
  const onsets = (mi) => piece.notes.filter((n) => n.measure === mi).map((n) => Math.round(eval(n.pos) * 4))
  const themeOn = [1, 2, 3, 4].map(onsets)
  const name = (n) => ({ C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' }[n.s] + (n.a < 0 ? 'b' : '') + n.o)
  const res = { inBox: true, fits: true, overlap: true, endTonic: 0, endLong: 0, phraseEnds: 0, phraseEndTotal: 0, rhythmLike: 0, identical: 0, bigLeaps: 0, steps: 0, seeds: 200, sample: '' }
  for (let seed = 1; seed <= res.seeds; seed++) {
    const solo = S.exampleSolo(piece, tones, rng(seed))
    let prev = null
    fill.forEach((mi, k) => {
      const ns = solo[mi] ?? []
      for (const n of ns) {
        if (!box.has(S.midiOf(n))) res.inBox = false
        if (n.p + n.d > 16) res.fits = false
        if (prev !== null) { const d = Math.abs(tones.findIndex((t) => t.midi === S.midiOf(n)) - prev); res.steps++; if (d > 3) res.bigLeaps++ }
        prev = tones.findIndex((t) => t.midi === S.midiOf(n))
      }
      for (let i = 1; i < ns.length; i++) if (ns[i].p < ns[i - 1].p + ns[i - 1].d) res.overlap = false
      if ((k % 4 === 3 && k < 12) || k === fill.length - 1) { res.phraseEndTotal++; const l = ns[ns.length - 1]; if (l && l.d >= 4) res.phraseEnds++ }
    })
    const last = solo[fill[fill.length - 1]]; const ln = last[last.length - 1]
    if (ln.s === 'C') res.endTonic++
    if (ln.d >= 8) res.endLong++
    // the first phrase: rhythm close to the theme
    const first = [0, 1, 2, 3].map((k) => (solo[fill[k]] ?? []).map((n) => n.p))
    const same = first.reduce((a, on, k) => a + on.filter((x) => themeOn[k].includes(x)).length, 0)
    const total = themeOn.reduce((a, on) => a + on.length, 0)
    if (same / total >= 0.6) res.rhythmLike++
    if (JSON.stringify(solo) === JSON.stringify(S.exampleSolo(piece, tones, rng(seed + 1000)))) res.identical++
    if (seed === 7) res.sample = fill.map((mi) => `${piece.measures[mi].number}: ` + (solo[mi] ?? []).map((n) => `${name(n)}/${n.d}${n.t ? '~' : ''}`).join(' ')).join('\n')
  }
  res.themeText = [1, 2, 3, 4, 5, 6, 7, 8].map((mi) => `${mi}: ` + piece.notes.filter((n) => n.measure === mi).map((n) => `${({ C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' })[n.step]}${n.alter < 0 ? 'b' : ''}${n.octave}/${Math.round(eval(n.dur) * 4)}`).join(' ')).join('\n')
  return res
})
console.log('thema:\n' + r.themeText + '\n\nvoorbeeld (seed 7):\n' + r.sample + '\n')
ok(r.inBox && r.fits && r.overlap, 'alle tonen uit het kader, niets te lang, geen overlap (200 voorbeelden)')
ok(r.rhythmLike >= r.seeds * 0.8, `eerste zin volgt het ritme van het thema (${r.rhythmLike}/${r.seeds})`)
ok(r.endTonic === r.seeds && r.endLong === r.seeds, `slot op do, lange noot (${r.endTonic}/${r.seeds})`)
ok(r.phraseEnds === r.phraseEndTotal, `elke zin eindigt op een noot van minstens een tel (${r.phraseEnds}/${r.phraseEndTotal})`)
ok(r.bigLeaps / r.steps < 0.05, `weinig grote sprongen (${(100 * r.bigLeaps / r.steps).toFixed(1)}%)`)
ok(r.identical === 0, 'elke keer een ander voorbeeld')
console.log(logs.join('\n') || 'geen paginafouten'); await b.close()
if (fails || logs.length) process.exit(1)
