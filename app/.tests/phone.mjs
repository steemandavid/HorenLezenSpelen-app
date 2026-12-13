import { chromium } from 'playwright'
const out = '/tmp/claude-1000/s/404212014945/scratchpad/pw'
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 412, height: 915 } }); const logs=[]
p.on('pageerror', e => logs.push(e.message))
await p.goto('http://localhost:5180/?today=2026-12-19&view=today'); await p.waitForSelector('#hwGo'); await p.click('#hwGo'); await p.waitForSelector('.week', { state: 'attached' }); await p.waitForTimeout(300)
await p.screenshot({ path: `${out}/30-phone-today.png` })
await p.goto('http://localhost:5180/?view=lesson'); await p.waitForSelector('.chart'); await p.screenshot({ path: `${out}/31-phone-les.png` })
console.log(logs.join('\n') || 'geen fouten'); await b.close()
