import { chromium } from 'playwright'
const out = '/tmp/claude-1000/s/791407600311/scratchpad/v'
const b = await chromium.launch(); const logs = []
const p = await b.newPage({ viewport: { width: 1180, height: 820 } }); p.on('pageerror', e => logs.push(e.message))
const u = 'http://localhost:5180/voorstellen/index.html?p=11&dev=land&long=0&full=1'
await p.goto(u); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/11-a.png` })
await p.click('[data-a="pickbtn"]'); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/11-b.png` })
await p.click('[data-a="srch"]'); await p.keyboard.type('mol'); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/11-c.png` })
await p.mouse.click(600, 700); await p.click('[data-g="fing"]'); await p.click('[data-k="mark"]'); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/11-d.png` })
await p.setViewportSize({ width: 390, height: 844 }); await p.goto(u.replace('dev=land', 'dev=phone')); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/11-e.png` })
console.log(logs.join('\n') || 'geen fouten'); await b.close()
