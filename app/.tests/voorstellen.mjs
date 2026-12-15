import { chromium } from 'playwright'
const out = '/tmp/claude-1000/s/791407600311/scratchpad/v'
const b = await chromium.launch(); const logs = []
const [ps, dev, long] = [process.argv[2].split(','), process.argv[3] || 'land', process.argv[4] || '0']
const sz = { land: [1180, 820], port: [820, 1180], phone: [390, 844], laptop: [1440, 900] }[dev]
const p = await b.newPage({ viewport: { width: sz[0], height: sz[1] } })
p.on('pageerror', e => logs.push(e.message))
for (const n of ps) {
  await p.goto(`http://localhost:5180/voorstellen/index.html?p=${n}&dev=${dev}&long=${long}&full=1`); await p.waitForTimeout(300)
  await p.screenshot({ path: `${out}/p${n}-${dev}-${long}.png` })
  if (process.argv[5]) { // interaction: open first chip and play
    await p.click('[data-g="lagen"], [data-g="all"], [data-a="drawer"]'); await p.waitForTimeout(250)
    await p.screenshot({ path: `${out}/p${n}-${dev}-open.png` })
    await p.mouse.click(5, sz[1] - 5); await p.click('[data-a="play"]'); await p.waitForTimeout(+process.argv[5])
    await p.screenshot({ path: `${out}/p${n}-${dev}-play.png` })
  }
}
console.log(logs.join('\n') || 'geen fouten'); await b.close()
