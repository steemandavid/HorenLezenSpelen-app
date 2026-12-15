/**
 * Demo mode (SPEC §4.15): a build of the app (VITE_DEMO=1, tools/build_demo.sh) at /trompet/demo/,
 * open without login, with only the app's own example piece (demo/ in this repo; nothing from the
 * book), without sync and without a service worker.
 *
 * The demo lives on the same origin as the real app, so it would share its localStorage: in the
 * demo every key gets its own prefix, so it never reads or changes the real settings, statistics
 * or plans (which the real app would then sync). Import this module before anything else.
 */
export const DEMO = import.meta.env.VITE_DEMO === '1'

if (DEMO) {
  const real = window.localStorage
  const P = 'hlsdemo|'
  const keys = () => {
    const out: string[] = []
    for (let i = 0; i < real.length; i++) {
      const k = real.key(i)!
      if (k.startsWith(P)) out.push(k.slice(P.length))
    }
    return out
  }
  const shim: Storage = {
    get length() { return keys().length },
    key: (i: number) => keys()[i] ?? null,
    getItem: (k: string) => real.getItem(P + k),
    setItem: (k: string, v: string) => real.setItem(P + k, String(v)),
    removeItem: (k: string) => real.removeItem(P + k),
    clear: () => keys().forEach((k) => real.removeItem(P + k)),
  }
  Object.defineProperty(window, 'localStorage', { value: shim, configurable: true })
}
