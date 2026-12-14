import './style.css'
import { Player, type PlayOptions } from './player'
import { ScoreView, type LayerOptions } from './score'
import { orderLabels } from './timeline'
import { CountView } from './beats'
import type { IndexEntry, Phrase, Piece } from './types'
import { LessonView, type Lesson } from './lesson'
import { TodayView, savePlan } from './today'
import type { Task, WeekPlan } from './planner'

const DEEL = 'deel1'
let allPieces: IndexEntry[] = []

/** Search a piece by (part of its) title or by track number: "taiga", "Melodie van de taiga", "95". */
function searchPieces(q: string): IndexEntry[] {
  const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const n = norm(q.trim())
  if (!n) return []
  const digits = /^\d+$/.test(n)
  return allPieces
    .filter((p) => (digits && String(p.track).startsWith(n)) || norm(p.title).includes(n))
    .sort((a, b) => (String(a.track) === n ? 0 : 1) - (String(b.track) === n ? 0 : 1) || (a.les - b.les))
    .slice(0, 8)
}

function bindSearch() {
  const input = $<HTMLInputElement>('q')
  const list = $('qResults')
  let results: IndexEntry[] = []
  const show = () => {
    results = searchPieces(input.value)
    list.innerHTML = results.length
      ? results.map((p, i) => `<button role="option" data-id="${p.id}" data-i="${i}"><small>Les ${p.les}${p.track ? ` · Track ${p.track}` : ''}</small>${p.title}</button>`).join('')
      : input.value.trim() ? '<div class="none">Geen stuk gevonden</div>' : ''
    list.hidden = !list.innerHTML
  }
  const pick = (id: string) => {
    input.value = ''
    list.hidden = true
    if (allPieces.some((p) => p.id === id)) { $<HTMLSelectElement>('piece').value = id; void openPiece(id).then(() => showView('practice')) }
  }
  input.oninput = show
  input.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (results[0]) pick(results[0].id) }
    if (e.key === 'Escape') { input.value = ''; list.hidden = true }
    if (e.key === 'ArrowDown') list.querySelector<HTMLButtonElement>('button')?.focus()
  }
  list.onclick = (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) pick(b.dataset.id!) }
  list.onkeydown = (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const btns = [...list.querySelectorAll<HTMLButtonElement>('button')]
      const i = btns.indexOf(b) + (e.key === 'ArrowDown' ? 1 : -1)
      btns[Math.max(0, Math.min(btns.length - 1, i))]?.focus()
    }
  }
  input.onblur = () => window.setTimeout(() => { list.hidden = true }, 150)
  input.onfocus = () => { if (input.value.trim()) show() }
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

// ---------- persisted per-piece data ----------
interface Stored {
  custom: Phrase[]
  progress: Record<string, { color?: string; best?: number; count?: number }>
  marks: number[]
}
const load = (id: string): Stored =>
  ({ custom: [], progress: {}, marks: [], ...JSON.parse(localStorage.getItem(`hls:${id}`) || '{}') })
const save = (id: string, s: Stored) => localStorage.setItem(`hls:${id}`, JSON.stringify(s))
const settingsKey = 'hls:settings'

// ---------- app state ----------
let piece: Piece
let stored: Stored
let labels: string[] = []
let sel = { a: 0, b: 0, key: 'all' }
let tapStart: number | null = null // playOrder index of first tap
let nokStreak = 0
let wakeLock: any = null

const layers: LayerOptions = { rhythm: false, names: false, fingering: 'special', colorSpecial: true, bookLayout: false, zoom: 48, beats: 'beats', numbers: true, articulation: false, dynamics: false }
const opts: PlayOptions = {
  source: 'track', tempo: 0.7, barClick: false, rhythmClick: false, barVolume: 0.7, rhythmVolume: 0.6,
  synthVolume: 0.8, countIn: true, loop: true, rhythmOnly: false,
}
Object.assign(opts, JSON.parse(localStorage.getItem(settingsKey) || '{}').opts || {})
Object.assign(layers, JSON.parse(localStorage.getItem(settingsKey) || '{}').layers || {})
const persistSettings = () => localStorage.setItem(settingsKey, JSON.stringify({ opts, layers }))

const score = new ScoreView($('score'))
const countView = new CountView($('count'))
const player = new Player()
const pieceCache = new Map<string, Piece>()
const fetchPiece = async (id: string): Promise<Piece> => {
  if (!pieceCache.has(id)) pieceCache.set(id, await fetch(`content/${DEEL}/${id}.json`).then((r) => r.json()))
  return pieceCache.get(id)!
}
const lessonView = new LessonView($('view-lesson'), player)
const todayView = new TodayView($('view-today'), fetchPiece)
let activeTask: { task: Task; plan: WeekPlan } | null = null

// ---------- views ----------
type View = 'today' | 'practice' | 'lesson'
function showView(v: View) {
  if (v !== 'practice') stop()
  document.querySelectorAll('.view').forEach((e) => e.classList.toggle('on', e.id === `view-${v}`))
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === v))
  document.body.classList.toggle('in-practice', v === 'practice')
  localStorage.setItem('hls:view', v)
  if (v === 'today') todayView.show()
  if (v === 'lesson') void lessonView.show()
  if (v === 'practice') render()
}

async function startTask(task: Task, plan: WeekPlan) {
  if (task.kind === 'intro' || !task.pieceId) {
    activeTask = { task, plan }
    lessonView.onTaskDone = () => { lessonView.onTaskDone = null; finishTask(true) }
    showView('lesson')
    void lessonView.show(plan.les)
    return
  }
  activeTask = { task, plan }
  const pr = task.preset
  if (pr.rhythm !== undefined) { layers.rhythm = pr.rhythm; opts.rhythmOnly = pr.rhythm }
  if (pr.names !== undefined) layers.names = pr.names
  if (pr.fingering) layers.fingering = pr.fingering
  if (pr.source) opts.source = pr.source
  syncSource()
  if (pr.barClick !== undefined) opts.barClick = pr.barClick
  if (pr.rhythmClick !== undefined) opts.rhythmClick = pr.rhythmClick
  persistSettings()
  $<HTMLSelectElement>('piece').value = task.pieceId
  await openPiece(task.pieceId)
  // tempo: the task's start tempo, or the best tempo reached so far for this phrase if higher
  const best = stored.progress[task.phraseKey ?? 'all']?.best
  setTempo(task.kind === 'doorspelen' ? 1 : Math.max(pr.tempo ?? opts.tempo, best ? Math.min(1, best) : 0))
  if (task.phraseKey && task.phraseKey !== 'all') {
    const p = allPhrases().find((x) => `${x.start}-${x.end}` === task.phraseKey)
    if (p) selectPhrase(p)
  }
  if (task.kind === 'doorspelen') opts.loop = false, ($<HTMLInputElement>('loop').checked = false)
  $('taskTitle').textContent = task.title
  $('taskDetail').textContent = task.detail
  $('taskBar').hidden = false
  showView('practice')
}

function finishTask(markDone: boolean) {
  if (activeTask && markDone) {
    const t = activeTask.plan.days.flatMap((d) => d.tasks).find((x) => x.id === activeTask!.task.id)
    if (t) t.done = true
    savePlan(activeTask.plan)
  }
  activeTask = null
  lessonView.onTaskDone = null
  $('taskBar').hidden = true
  showView('today')
}

// ---------- loading ----------
async function init() {
  const idx: { pieces: IndexEntry[] } = await fetch(`content/${DEEL}/index.json`).then((r) => r.json())
  const lessen: { lessen: Lesson[] } = await fetch(`content/${DEEL}/lessen.json`).then((r) => r.json()).catch(() => ({ lessen: [] }))
  allPieces = idx.pieces
  bindSearch()
  lessonView.setData(lessen.lessen, idx.pieces)
  todayView.setData(lessen.lessen, idx.pieces)
  lessonView.onOpenPiece = (id) => { $<HTMLSelectElement>('piece').value = id; void openPiece(id).then(() => showView('practice')) }
  todayView.onStartTask = (t, plan) => void startTask(t, plan)
  todayView.onOpenLesson = (les) => { showView('lesson'); void lessonView.show(les) }
  todayView.onOffline = (msg) => void makeOffline(idx.pieces, msg)
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => (b.onclick = () => showView(b.dataset.view as View)))
  $('taskDone').onclick = () => finishTask(true)
  $('taskBack').onclick = () => finishTask(false)
  const selEl = $<HTMLSelectElement>('piece')
  selEl.innerHTML = idx.pieces
    .map((p) => `<option value="${p.id}">Les ${p.les}${p.track ? ` · Track ${p.track}` : ''} · ${p.title}</option>`)
    .join('')
  const last = localStorage.getItem('hls:last')
  if (last && idx.pieces.some((p) => p.id === last)) selEl.value = last
  selEl.onchange = () => openPiece(selEl.value)
  bindControls()
  await openPiece(selEl.value)
  const v = (new URLSearchParams(location.search).get('view') || localStorage.getItem('hls:view') || 'today') as View
  showView(v)
}

async function openPiece(id: string) {
  player.stop()
  localStorage.setItem('hls:last', id)
  const [p, xml] = await Promise.all([
    fetchPiece(id),
    fetch(`content/${DEEL}/${id}.musicxml`).then((r) => r.text()),
  ])
  piece = p
  stored = load(id)
  labels = orderLabels(piece)
  score.userMarks = new Set(stored.marks)
  await score.load(piece, xml)
  player.setPiece(piece)
  syncSource()
  selectWhole()
  syncControls()
  render()
}

function render() {
  if (!piece || !document.body.classList.contains('in-practice')) return
  score.beats.showRhythm = opts.rhythmClick
  score.render(layers)
  applyFocus()
  renderStrip()
}

// ---------- selection ----------
function selectWhole() {
  const firstMusic = piece.playOrder.findIndex((mi) => !piece.measures[mi].intro)
  // the whole piece includes the intro when playing with the track
  sel = { a: 0, b: piece.playOrder.length - 1, key: 'all' }
  if (firstMusic < 0) sel.a = 0
}

function selectPhrase(p: Phrase) {
  sel = { a: p.start, b: p.end, key: `${p.start}-${p.end}` }
  tapStart = null
  afterSelect()
}

function afterSelect() {
  applyFocus()
  renderPhrases()
  renderStrip()
  showProgress()
  if (player.state.playing) play()
}

function applyFocus() {
  if (sel.key === 'all') score.setFocus(null)
  else score.setFocus(new Set(piece.playOrder.slice(sel.a, sel.b + 1)))
}

function allPhrases(): Phrase[] {
  return [...piece.phrases, ...stored.custom]
}

function renderPhrases() {
  const list = $('phraseList')
  const chip = (label: string, key: string, color?: string, custom = false) =>
    `<button class="chip ${sel.key === key ? 'on' : ''} ${color ?? ''}" data-key="${key}">${label}${custom ? ' <span class="x" data-del="' + key + '">×</span>' : ''}</button>`
  list.innerHTML =
    chip('Hele stuk', 'all', stored.progress.all?.color) +
    allPhrases()
      .map((p) => chip(p.label, `${p.start}-${p.end}`, stored.progress[`${p.start}-${p.end}`]?.color, p.custom))
      .join('')
  list.querySelectorAll<HTMLButtonElement>('button.chip').forEach((b) => {
    b.onclick = (e) => {
      const del = (e.target as HTMLElement).dataset.del
      if (del) {
        stored.custom = stored.custom.filter((p) => `${p.start}-${p.end}` !== del)
        save(piece.id, stored)
        if (sel.key === del) { selectWhole(); afterSelect() } else renderPhrases()
        return
      }
      const key = b.dataset.key!
      if (key === 'all') { selectWhole(); afterSelect(); return }
      const p = allPhrases().find((x) => `${x.start}-${x.end}` === key)
      if (p) selectPhrase(p)
    }
  })
  $('selHint').textContent =
    tapStart !== null ? `Begin: ${labels[tapStart]} — tik nu op de laatste maat` : 'Eigen zin: tik op een begin- en eindmaat (in de partituur of in de balk)'
}

/** Two taps (on a measure in the score or on a box of the strip) define a custom phrase; the first gets a frame. */
function tapOrderIndex(k: number) {
  if (tapStart === null) {
    tapStart = k
    renderPhrases()
    renderStrip()
    score.setTapMeasure(piece.playOrder[k])
    return
  }
  let a = tapStart, b = k
  if (b < a) [a, b] = [b, a]
  tapStart = null
  score.setTapMeasure(null)
  const ms = piece.playOrder.slice(a, b + 1).map((mi) => piece.measures[mi].number)
  const p: Phrase = { start: a, end: b, label: `maat ${ms[0]}–${ms[ms.length - 1]}`.replace(/^maat (\S+)–\1$/, 'maat $1'), measures: ms, custom: true }
  if (!allPhrases().some((x) => x.start === a && x.end === b)) {
    stored.custom.push(p)
    save(piece.id, stored)
  }
  selectPhrase(p)
}

function scoreMeasureTapped(measureIdx: number) {
  // map a score measure to a playOrder index: the first occurrence at/after the start tap (or the first overall)
  const from = tapStart ?? 0
  let k = piece.playOrder.findIndex((mi, i) => i >= from && mi === measureIdx)
  if (k < 0) k = piece.playOrder.indexOf(measureIdx)
  if (k >= 0) tapOrderIndex(k)
}

// ---------- strip (play order with the measure numbers) ----------
function renderStrip() {
  const strip = $('strip')
  if (!piece) return
  strip.innerHTML = piece.playOrder
    .map((mi, k) => {
      const m = piece.measures[mi]
      const cls = [
        'box',
        m.intro ? 'intro' : '',
        m.ending ? 'volta' : '',
        m.coda ? 'coda' : '',
        k >= sel.a && k <= sel.b && sel.key !== 'all' ? 'insel' : '',
        k === player.state.k && player.state.playing ? 'cur' : '',
        k === tapStart ? 'tap' : '',
        k > 0 && piece.playOrder[k - 1] !== mi - 1 && !m.ending ? 'jump' : '',
      ].join(' ')
      return `<button class="${cls}" data-k="${k}" title="${labels[k]}">${m.intro ? 'i' : m.number}</button>`
    })
    .join('')
  strip.querySelectorAll<HTMLButtonElement>('button.box').forEach((b) => (b.onclick = () => tapOrderIndex(Number(b.dataset.k))))
}

// ---------- progress / trainer ----------
function showProgress() {
  const pr = stored.progress[sel.key] || {}
  $('best').textContent = `${pr.count ?? 0}× geoefend · beste tempo ${Math.round((pr.best ?? 0) * 100)}%`
  document.querySelectorAll<HTMLButtonElement>('button.pr').forEach((b) => b.classList.toggle('on', b.dataset.c === pr.color))
}

function setTempo(t: number) {
  opts.tempo = Math.round(Math.min(1.2, Math.max(0.4, t)) * 100) / 100
  $('tempoVal').textContent = `${Math.round(opts.tempo * 100)}% · ♩=${Math.round(player.bpm * opts.tempo)}`
  player.update({ tempo: opts.tempo })
  persistSettings()
}

// ---------- playback ----------
function play() {
  player.start(sel.a, sel.b, opts)
  score.beats.setTicks(player.visTicks)
  $('play').textContent = '■'
  $('play').classList.add('on')
  try { (navigator as any).wakeLock?.request('screen').then((w: any) => (wakeLock = w)).catch(() => {}) } catch { /* */ }
}
function stop() {
  player.stop()
  $('play').textContent = '▶'
  $('play').classList.remove('on')
  wakeLock?.release?.(); wakeLock = null
}

player.onState = (s) => {
  score.setCurrent(s.noteId)
  $('where').textContent = s.playing ? (s.counting ? 'Aftellen…' : labels[s.k] ?? '') : ''
  // the number of the measure being played lights up above the staff
  score.beats.setCurrentMeasure(s.playing ? piece.playOrder[s.k] : null)
  document.querySelectorAll('#strip .box.cur').forEach((e) => e.classList.remove('cur'))
  if (s.playing) document.querySelector(`#strip .box[data-k="${s.k}"]`)?.classList.add('cur')
  if (!s.playing) stop()
}
// visible metronome: beats on the staff and the "Tel 1 2 3" display while counting in
player.onClock = (q) => {
  score.beats.update(q)
  $('where').hidden = countView.update(player.visTicks, q)
}
player.onLoop = () => {
  const pr = (stored.progress[sel.key] ||= {})
  pr.count = (pr.count ?? 0) + 1
  save(piece.id, stored)
  showProgress()
}

// ---------- controls ----------
function seg(id: string, value: string, onPick: (v: string) => void) {
  const el = $(id)
  el.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.classList.toggle('on', b.dataset.v === value)
    b.onclick = () => { onPick(b.dataset.v!); el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)) }
  })
}

function syncControls() {
  $<HTMLInputElement>('srcTrack').disabled = !player.canUseTrack()
  $<HTMLInputElement>('srcTrack').title = player.canUseTrack() ? '' : 'Geen boek-track gekoppeld aan dit stuk'
  syncSource()
  seg('lFing', layers.fingering, (v) => { layers.fingering = v as LayerOptions['fingering']; persistSettings(); render() })
  const chk = (id: string, get: () => boolean, set: (v: boolean) => void) => {
    const el = $<HTMLInputElement>(id)
    el.checked = get()
    el.onchange = () => { set(el.checked); persistSettings() }
  }
  chk('lRhythm', () => layers.rhythm, (v) => { layers.rhythm = v; opts.rhythmOnly = v; player.update({ rhythmOnly: v }); render() })
  chk('lNames', () => layers.names, (v) => { layers.names = v; render() })
  chk('lNums', () => layers.numbers, (v) => { layers.numbers = v; render() })
  chk('lArtic', () => layers.articulation, (v) => { layers.articulation = v; render() })
  chk('lDynamiek', () => layers.dynamics, (v) => { layers.dynamics = v; render() })
  chk('lBeats', () => layers.beats !== 'off', (v) => { layers.beats = v ? (layers.beats === 'off' ? 'beats' : layers.beats) : 'off'; render() })
  chk('lOffbeats', () => layers.beats === 'offbeats', (v) => { layers.beats = v ? 'offbeats' : 'beats'; render() })
  chk('barClick', () => opts.barClick, (v) => player.update({ barClick: (opts.barClick = v) }))
  chk('rhythmClick', () => opts.rhythmClick, (v) => { player.update({ rhythmClick: (opts.rhythmClick = v) }); render() })
  chk('countIn', () => opts.countIn, (v) => (opts.countIn = v))
  chk('loop', () => opts.loop, (v) => player.update({ loop: (opts.loop = v) }))
  const rng = (id: string, get: () => number, set: (v: number) => void) => {
    const el = $<HTMLInputElement>(id)
    el.value = String(get())
    el.oninput = () => { set(Number(el.value)); persistSettings() }
  }
  rng('barVol', () => opts.barVolume, (v) => player.update({ barVolume: (opts.barVolume = v) }))
  rng('rhythmVol', () => opts.rhythmVolume, (v) => player.update({ rhythmVolume: (opts.rhythmVolume = v) }))
  rng('synthVol', () => opts.synthVolume, (v) => player.update({ synthVolume: (opts.synthVolume = v) }))
  setTempo(opts.tempo)
  renderPhrases()
  showProgress()
}

/** The two switches "Boek-track" and "Trompet" show the setting; without a usable track the synth takes over. */
function syncSource() {
  const can = player.canUseTrack()
  const src = opts.source
  $<HTMLInputElement>('srcTrack').disabled = !can
  $<HTMLInputElement>('srcTrack').checked = can && (src === 'track' || src === 'both')
  $<HTMLInputElement>('srcSynth').checked = src === 'synth' || src === 'both' || (!can && src === 'track')
}

function bindControls() {
  for (const id of ['srcTrack', 'srcSynth'])
    $<HTMLInputElement>(id).onchange = () => {
      opts.source = Player.sourceOf($<HTMLInputElement>('srcTrack').checked, $<HTMLInputElement>('srcSynth').checked)
      persistSettings()
      if (player.state.playing) play()
    }
  const controls = $('controls')
  const setCollapsed = (c: boolean) => {
    controls.classList.toggle('collapsed', c)
    $('more').textContent = c ? 'Opties ▾' : 'Opties ▴'
    $('more').setAttribute('aria-expanded', String(!c))
    localStorage.setItem('hls:collapsed', c ? '1' : '0')
    render()
  }
  const stored0 = localStorage.getItem('hls:collapsed')
  controls.classList.toggle('collapsed', stored0 ? stored0 === '1' : window.innerWidth < 700)
  $('more').textContent = controls.classList.contains('collapsed') ? 'Opties ▾' : 'Opties ▴'
  $('more').onclick = () => setCollapsed(!controls.classList.contains('collapsed'))
  $('play').onclick = () => (player.state.playing ? stop() : play())
  $('tempoDown').onclick = () => setTempo(opts.tempo - 0.05)
  $('tempoUp').onclick = () => setTempo(opts.tempo + 0.05)
  $('ok').onclick = () => {
    nokStreak = 0
    const pr = (stored.progress[sel.key] ||= {})
    pr.best = Math.max(pr.best ?? 0, opts.tempo)
    save(piece.id, stored)
    if (opts.tempo < 1) setTempo(opts.tempo + 0.05)
    showProgress()
  }
  $('nok').onclick = () => {
    nokStreak++
    if (nokStreak >= 2) { setTempo(opts.tempo - 0.05); nokStreak = 0 }
  }
  document.querySelectorAll<HTMLButtonElement>('button.pr').forEach((b) => {
    b.onclick = () => {
      const pr = (stored.progress[sel.key] ||= {})
      pr.color = b.dataset.c
      save(piece.id, stored)
      showProgress()
      renderPhrases()
    }
  })
  score.onNoteClick = (id, measureIdx) => {
    if ($<HTMLInputElement>('markMode').checked) {
      const n = piece.notes.find((x) => x.id === id)!
      if (score.userMarks.has(n.midi)) score.userMarks.delete(n.midi)
      else score.userMarks.add(n.midi)
      stored.marks = [...score.userMarks]
      save(piece.id, stored)
      render()
      return
    }
    scoreMeasureTapped(measureIdx)
  }
  score.onMeasureClick = (mi) => { if (!$<HTMLInputElement>('markMode').checked) scoreMeasureTapped(mi) }
  let rt: number | undefined
  window.addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(render, 250) })
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); $('play').click() }
  })
}

// ---------- offline (PWA) ----------
const secure = location.protocol === 'https:' || location.hostname === 'localhost'
if ('serviceWorker' in navigator && import.meta.env.PROD && secure) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

/** Download every piece, score and track of the part into the service worker cache. */
async function makeOffline(pieces: IndexEntry[], msg: HTMLElement) {
  if (!('caches' in window) || !secure || !navigator.serviceWorker?.controller) {
    msg.textContent = 'Offline gebruik werkt enkel via https (de online versie).'
    return
  }
  await (navigator.storage as any)?.persist?.()
  const urls = [`content/${DEEL}/index.json`, `content/${DEEL}/lessen.json`, './']
  for (const p of pieces) {
    urls.push(`content/${DEEL}/${p.id}.json`, `content/${DEEL}/${p.id}.musicxml`)
    const full = await fetchPiece(p.id)
    if (full.audio) urls.push(full.audio.file)
  }
  const cache = await caches.open('hls-v1')
  let n = 0
  for (const u of urls) {
    msg.textContent = `Downloaden… ${n}/${urls.length}`
    try {
      const abs = new URL(u, location.href)
      abs.search = ''
      const res = await fetch(abs, { credentials: 'same-origin' })
      if (res.ok) await cache.put(abs.toString(), res)
    } catch { /* keep going */ }
    n++
  }
  const est = await navigator.storage?.estimate?.()
  msg.textContent = `Klaar: ${pieces.length} stukken offline beschikbaar` + (est?.usage ? ` (${Math.round(est.usage / 1e6)} MB in gebruik)` : '') + '.'
}

init().catch((e) => {
  document.body.insertAdjacentHTML('beforeend', `<pre class="err">${String(e?.stack || e)}</pre>`)
})
