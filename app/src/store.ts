/**
 * Local storage that can be synchronised between devices (SPEC §4.13).
 * Every synced key written through `set` gets a timestamp in `hls:sync:meta`; sync.ts merges per key
 * (newest wins). Statistics live per device in `hls:stats:<device>`, so they only add up and never
 * overwrite each other.
 */

const META = 'hls:sync:meta'
/** keys that stay on this device */
const LOCAL = new Set(['hls:device', META, 'hls:sync:pushed', 'hls:view', 'hls:collapsed', 'hls:migrated'])

export const isSynced = (key: string) => key.startsWith('hls:') && !LOCAL.has(key)

/** A random id per device (browser), made once. */
export const DEVICE: string = (() => {
  let id = localStorage.getItem('hls:device')
  if (!id) {
    id = Math.random().toString(36).slice(2, 10)
    localStorage.setItem('hls:device', id)
  }
  return id
})()

let meta: Record<string, number> = JSON.parse(localStorage.getItem(META) || '{}')
const saveMeta = () => localStorage.setItem(META, JSON.stringify(meta))

/** Called after every local change of a synced key (sync.ts schedules a push). */
export const listeners: ((key: string) => void)[] = []

export const getRaw = (key: string) => localStorage.getItem(key)
export const getJson = <T>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key)
  if (raw == null) return fallback
  try { return JSON.parse(raw) as T } catch { return fallback }
}

/** Write a value (a string is stored as is, anything else as JSON) and remember when. */
export function set(key: string, value: unknown) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value)
  if (localStorage.getItem(key) === raw) return
  localStorage.setItem(key, raw)
  if (!isSynced(key)) return
  meta[key] = Date.now()
  saveMeta()
  listeners.forEach((f) => f(key))
}

/** The time of the last change of a key; 0 = written before syncing existed (never synced). */
export const stamp = (key: string) => meta[key] ?? 0

/** Store a value that came from another device, with its own timestamp (no push). */
export function setFromRemote(key: string, raw: string, t: number) {
  localStorage.setItem(key, raw)
  meta[key] = t
  saveMeta()
}

/** Give a key a fresh timestamp, so that it gets pushed (after merging old data). */
export function touch(key: string) {
  meta[key] = Date.now()
  saveMeta()
}

export function syncedKeys(): string[] {
  const out: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!
    if (isSynced(k)) out.push(k)
  }
  return out
}

// ---------- statistics per device ----------
export interface PieceStats {
  /** practice time in seconds */
  secs: number
  /** completed passes ("× geoefend") */
  count: number
  /** the last passes: tempo, rhythm only, time */
  plays: { t: number; r: boolean; at?: number }[]
}
export type DeviceStats = Record<string, PieceStats>

const statsKey = (dev = DEVICE) => `hls:stats:${dev}`
export const myStats = (): DeviceStats => getJson<DeviceStats>(statsKey(), {})
export function updateMyStats(pieceId: string, f: (s: PieceStats) => void) {
  const all = myStats()
  const s = (all[pieceId] ||= { secs: 0, count: 0, plays: [] })
  f(s)
  s.plays = s.plays.slice(-10)
  set(statsKey(), all)
}

/** Statistics of a piece over all devices. */
export function totalStats(pieceId: string): PieceStats {
  const out: PieceStats = { secs: 0, count: 0, plays: [] }
  for (const k of syncedKeys().filter((k) => k.startsWith('hls:stats:'))) {
    const s = getJson<DeviceStats>(k, {})[pieceId]
    if (!s) continue
    out.secs += s.secs || 0
    out.count += s.count || 0
    out.plays.push(...(s.plays ?? []))
  }
  out.plays.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
  return out
}

/**
 * One-time move of this device's counts from the piece data (before 2026-12-15) to its own
 * statistics key, so that they are kept and add up with the other devices.
 */
export function migrate() {
  if (localStorage.getItem('hls:migrated')) return
  const all = myStats()
  for (const k of syncedKeys()) {
    if (k.startsWith('hls:stats:') || ['hls:settings', 'hls:last', 'hls:week', 'hls:weeks'].includes(k)) continue
    const id = k.slice(4)
    const d = getJson<any>(k, null)
    if (!d || typeof d !== 'object' || !d.progress) continue
    const count = Object.values(d.progress as Record<string, { count?: number }>).reduce((a, p) => a + (p.count ?? 0), 0)
    if (!count && !d.plays?.length) continue
    const s = (all[id] ||= { secs: 0, count: 0, plays: [] })
    s.count += count
    s.plays.push(...(d.plays ?? []))
    for (const p of Object.values(d.progress as Record<string, { count?: number }>)) delete p.count
    delete d.plays
    localStorage.setItem(k, JSON.stringify(d)) // timestamp stays 0: merged at the first sync
  }
  if (Object.keys(all).length) localStorage.setItem(statsKey(), JSON.stringify(all)) // idem
  localStorage.setItem('hls:migrated', '1')
}
