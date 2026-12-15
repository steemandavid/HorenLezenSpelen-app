/**
 * Synchronisation between devices through sync.php on the own site (SPEC §4.13).
 * Offline-first: everything works locally; when there is a connection this device sends its changed
 * keys and gets those of the other devices. Per key the newest wins; data written before syncing
 * existed (timestamp 0) is merged instead of overwritten, so no device loses its progress.
 */
import * as store from './store'

const URL_ = 'sync.php'
type Entry = { t: number; d: string }
type Entries = Record<string, Entry>

let pushed: Record<string, number> = JSON.parse(localStorage.getItem('hls:sync:pushed') || '{}')
const savePushed = () => localStorage.setItem('hls:sync:pushed', JSON.stringify(pushed))

/** Called with the keys that changed because of another device. */
export const onRemote: ((keys: string[]) => void)[] = []
/** 'ok' | 'offline' | 'busy': shown as a small dot */
export const onStatus: ((s: 'ok' | 'offline' | 'busy') => void)[] = []

let running: Promise<void> | null = null
let again = false

/** Send what changed here, take what changed elsewhere. */
export function syncNow(): Promise<void> {
  if (running) { again = true; return running }
  running = run().finally(() => {
    running = null
    if (again) { again = false; void syncNow() }
  })
  return running
}

function outgoing(): Entries {
  const out: Entries = {}
  for (const k of store.syncedKeys()) {
    const t = store.stamp(k)
    if (t > 0 && t !== pushed[k]) out[k] = { t, d: store.getRaw(k)! }
  }
  return out
}

async function run() {
  onStatus.forEach((f) => f('busy'))
  try {
    const send = outgoing()
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: send }),
      credentials: 'same-origin',
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(String(res.status))
    const server: { entries: Entries } = await res.json()
    for (const [k, e] of Object.entries(send)) if (server.entries[k]?.t === e.t) pushed[k] = e.t
    const changed = apply(server.entries)
    savePushed()
    if (changed.length) onRemote.forEach((f) => f(changed))
    onStatus.forEach((f) => f('ok'))
    // keys merged or written for the first time still have to go up
    if (Object.keys(outgoing()).length) again = true
  } catch {
    onStatus.forEach((f) => f('offline'))
  }
}

/** Bring the server's entries into local storage; returns the keys that changed here. */
function apply(entries: Entries): string[] {
  const changed: string[] = []
  for (const [k, e] of Object.entries(entries)) {
    if (!store.isSynced(k)) continue
    const localRaw = store.getRaw(k)
    const lt = store.stamp(k)
    if (localRaw != null && lt === 0) {
      // data from before syncing on this device: merge, then send the result
      const merged = merge(k, localRaw, e.d)
      store.setFromRemote(k, merged, e.t)
      store.touch(k)
      if (merged !== localRaw) changed.push(k)
    } else if (e.t > lt) {
      if (localRaw !== e.d) changed.push(k)
      store.setFromRemote(k, e.d, e.t)
      pushed[k] = e.t
    }
  }
  // local keys from before syncing that the server does not know yet: send them
  for (const k of store.syncedKeys()) if (!entries[k] && store.stamp(k) === 0) store.touch(k)
  return changed
}

const parse = (s: string) => { try { return JSON.parse(s) } catch { return s } }

/** Merge data of this device written before syncing (a) with what the server has (b). */
export function merge(key: string, a: string, b: string): string {
  const A = parse(a), B = parse(b)
  if (key === 'hls:settings' || key === 'hls:last' || typeof A !== 'object' || typeof B !== 'object' || !A || !B) return b
  if (key === 'hls:week') {
    // the plan of the most recent lesson; the same plan: ticked tasks of both
    if (A.lessonDate !== B.lessonDate) return JSON.stringify(A.lessonDate > B.lessonDate ? A : B)
    const doneA = new Set<string>(A.days.flatMap((d: any) => d.tasks).filter((t: any) => t.done).map((t: any) => t.id))
    for (const d of B.days) for (const t of d.tasks) if (doneA.has(t.id)) t.done = true
    return JSON.stringify(B)
  }
  if (key === 'hls:weeks') {
    const seen = new Set<string>()
    const all = [...B, ...A].filter((w: any) => (seen.has(w.lessonDate) ? false : (seen.add(w.lessonDate), true)))
    all.sort((x: any, y: any) => (x.lessonDate < y.lessonDate ? -1 : 1))
    return JSON.stringify(all.slice(-30))
  }
  if (key.startsWith('hls:stats:')) return b // one writer per key: cannot happen
  if (key.startsWith('hls:solo:') || key.startsWith('hls:commas:')) return b // a solo, own commas: the newest version wins
  // a piece: own phrases and marks of both, the highest status and best tempo
  const out = { ...A, ...B }
  const phr = new Map<string, any>()
  for (const p of [...(A.custom ?? []), ...(B.custom ?? [])]) phr.set(`${p.start}-${p.end}`, p)
  out.custom = [...phr.values()]
  out.marks = [...new Set([...(A.marks ?? []), ...(B.marks ?? [])])]
  if (A.status != null || B.status != null) out.status = Math.max(A.status ?? 0, B.status ?? 0)
  const prog: Record<string, any> = { ...(A.progress ?? {}) }
  for (const [k, v] of Object.entries<any>(B.progress ?? {})) {
    const o = prog[k] ?? {}
    prog[k] = { ...o, ...v, best: Math.max(o.best ?? 0, v.best ?? 0) || undefined }
  }
  out.progress = prog
  return JSON.stringify(out)
}

/** Start syncing: now, after local changes, when coming back to the app, every minute, when leaving. */
export function startSync() {
  let timer: number | undefined
  store.listeners.push(() => { clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 2000) })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
    else flush()
  })
  window.addEventListener('online', () => void syncNow())
  window.addEventListener('pagehide', flush)
  window.setInterval(() => { if (document.visibilityState === 'visible') void syncNow() }, 60000)
}

/** Leaving the app: send what is still waiting (keepalive survives closing the page). */
function flush() {
  const send = outgoing()
  if (!Object.keys(send).length) return
  try {
    void fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entries: send }), keepalive: true, credentials: 'same-origin' })
      .then((r) => r.ok && r.json()).then((s) => {
        if (!s) return
        for (const [k, e] of Object.entries(send)) if (s.entries?.[k]?.t === e.t) pushed[k] = e.t
        savePushed()
      }).catch(() => {})
  } catch { /* */ }
}

/** The first sync at start-up, but never wait longer than `ms` (offline-first). */
export function initialSync(ms = 2500): Promise<void> {
  return Promise.race([syncNow(), new Promise<void>((r) => setTimeout(r, ms))])
}
