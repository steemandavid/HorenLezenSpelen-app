// Practice time rules (SPEC §4.13): run with  node --experimental-strip-types .tests/practice.test.ts
import { PracticeClock, IDLE_MS, fmtDuration } from '../src/practice.ts'
const T0 = 1_766_000_000_000 // a real date: 0 means "no session" in the clock
let now = T0
const got: Record<string, number> = {}
const c = new PracticeClock((id, ms) => (got[id] = (got[id] ?? 0) + ms), () => now)
const min = 60000
let fails = 0
const ok = (cond: boolean, m: string) => { console.log((cond ? 'ok   ' : 'FAIL ') + m); if (!cond) fails++ }
c.open('a'); now = T0 + 2 * min; c.action(); now = T0 + 4 * min; c.action()
ok(got.a === 4 * min, 'acties binnen 5 min: alle tijd telt (4 min)')
now = T0 + 4 * min + IDLE_MS + 1; c.action()
ok(got.a === 4 * min, 'meer dan 5 min niets gedaan: die pauze telt niet')
now += 1 * min; c.action()
ok(got.a === 5 * min, 'daarna begint een nieuwe sessie en telt weer')
now += 1 * min; c.hidden(); now += 2 * min; c.visible(); now += 1 * min; c.action()
ok(got.a === 6 * min, 'scherm uit: de tijd na de laatste actie en terwijl het scherm uit was telt niet (enkel 1 min erna)')
c.open('b'); now += 3 * min; c.action()
ok(got.a === 6 * min && got.b === 3 * min, 'ander stuk: de tijd gaat naar het nieuwe stuk')
c.close(); now += 1 * min; c.action()
ok(got.b === 3 * min, 'stuk gesloten: niets telt meer')
ok(fmtDuration(65 * 60) === '1 u 05 min' && fmtDuration(12 * 60 + 5) === '12 min' && fmtDuration(45) === '45 s', 'weergave van de duur')
if (fails) process.exit(1)
