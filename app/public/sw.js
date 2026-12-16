// Service worker: makes the app usable offline.
//  - app shell (index.html) and content JSON/MusicXML: network first, cache as fallback
//  - hashed assets (JS/CSS/wasm), icons: cache first
//  - mp3: stored whole in the cache; Range requests (seeking) are answered from the cached file
const CACHE = 'hls-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  if (url.pathname.endsWith('.php')) return // sync: always the network, never a cached answer
  if (url.pathname.endsWith('.mp3')) return e.respondWith(audio(req))
  if (req.mode === 'navigate' || /\.(json|musicxml|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/'))
    return e.respondWith(networkFirst(req))
  e.respondWith(cacheFirst(req))
})

async function networkFirst(req) {
  const cache = await caches.open(CACHE)
  const key = stripSearch(req)
  try {
    // no-cache: always ask the server (revalidate), otherwise the browser may keep using an older
    // index.html from its own cache after a new version was put online
    const res = await fetch(req, { cache: 'no-cache' })
    if (res.ok && req.mode === 'navigate') {
      // only keep our own app as the start page (not an error or challenge page of the hosting)
      const html = await res.clone().text()
      if (!html.includes('id="piece"')) return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      await cache.put(key, new Response(html, { status: 200, headers: res.headers }))
      pruneAssets(cache, html)
      return res
    }
    if (res.ok) await cache.put(key, res.clone())
    return res
  } catch (err) {
    const hit = await cache.match(key)
    if (hit) return hit
    throw err
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) await cache.put(req, res.clone())
  return res
}

/** index.html?view=today and index.html share one cache entry */
function stripSearch(req) {
  const u = new URL(req.url)
  u.search = ''
  return u.toString()
}

async function audio(req) {
  const cache = await caches.open(CACHE)
  const key = stripSearch(req)
  let hit = await cache.match(key)
  if (!hit) {
    try {
      const res = await fetch(key, { credentials: 'same-origin' })
      if (!res.ok) return res
      await cache.put(key, res.clone())
      hit = res
    } catch (err) {
      return fetch(req)
    }
  }
  const range = req.headers.get('range')
  const buf = await hit.arrayBuffer()
  const type = hit.headers.get('content-type') || 'audio/mpeg'
  if (!range) {
    return new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(buf.byteLength), 'Accept-Ranges': 'bytes' } })
  }
  const m = /bytes=(\d*)-(\d*)/.exec(range)
  let start = m && m[1] ? Number(m[1]) : 0
  let end = m && m[2] ? Number(m[2]) : buf.byteLength - 1
  if (m && !m[1] && m[2]) { start = buf.byteLength - Number(m[2]); end = buf.byteLength - 1 } // suffix range
  end = Math.min(end, buf.byteLength - 1)
  const part = buf.slice(start, end + 1)
  return new Response(part, {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Length': String(part.byteLength),
      'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
      'Accept-Ranges': 'bytes',
    },
  })
}

/** After a new deploy: drop cached build assets (hashed names) that the new index.html no longer uses. */
async function pruneAssets(cache, html) {
  const used = new Set([...html.matchAll(/assets\/[\w.-]+/g)].map((m) => m[0]))
  if (!used.size) return
  for (const k of await cache.keys()) {
    const p = new URL(k.url).pathname
    const i = p.indexOf('assets/')
    // only the entry bundles (index-*.js/css) are referenced from index.html; leave other chunks alone
    if (i >= 0 && p.slice(i).startsWith('assets/index-') && !used.has(p.slice(i))) await cache.delete(k)
  }
}
