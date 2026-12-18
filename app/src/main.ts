import { DEMO } from './demo' // first: in the demo, storage is kept apart from the real app
import { openHelp } from './help'
import './style.css'
import { Player, VOICES, VOICE_RANGE, voiceUrl, type PlayOptions, type Voice } from './player'
import { ScoreView, type LayerOptions } from './score'
import { orderLabels } from './timeline'
import { CountView } from './beats'
import type { IndexEntry, Phrase, Piece } from './types'
import { flowBlocks, hasFlow } from './flow'
import { LessonView, bindEcho, echoCard, echoTrackUrl, type Echo, type Lesson } from './lesson'
import { TodayView, loadPlan, savePlan } from './today'
import type { Task, WeekPlan } from './planner'
import * as store from './store'
import { flushFeedback, openFeedback } from './feedback'
import { NOTATION_KEY, notation } from './music'
import * as sync from './sync'
import { PracticeClock, fmtDuration } from './practice'
import { applySolo, learnedTones, type Solo } from './solo'
import { SoloEditor } from './soloedit'
import { unroll } from './unroll'
import { ExerciseView } from './exerciseview'
import { decorate, trackOnly } from './special'
import { deelNo, deelOf, inDeel, lesName, offset, trackNo } from './deel'
import { Tapper, playVoice2 } from './duet'

const DEEL = DEMO ? 'demo' : 'deel1'
let allPieces: IndexEntry[] = []
/** the content folder of every piece (deel1, deel2...; SPEC §4.1) */
const pieceDir = new Map<string, string>()
const dirOf = (id: string) => pieceDir.get(id) ?? DEEL

/** Search a piece by (part of its) title or by track number: "taiga", "Melodie van de taiga", "95". */
function searchPieces(q: string): IndexEntry[] {
  const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const n = norm(q.trim())
  if (!n) return []
  const digits = /^\d+$/.test(n)
  return allPieces
    .filter((p) => (digits && trackNo(p.track).startsWith(n)) || norm(p.title).includes(n))
    .sort((a, b) => (trackNo(a.track) === n ? 0 : 1) - (trackNo(b.track) === n ? 0 : 1) || (a.les - b.les))
    .slice(0, 8)
}

const STATUS: [string, string][] = [['Nieuw', 'nog niet begonnen'], ['Ontdekken', 'ritme verkennen'], ['Aanleren', 'traag, 65 tot 85%'], ['Verfijnen', 'op vol tempo'], ['Gekend', 'zit erin']]
const statusOf = (id: string) => load(id).status ?? 0
let pickFilter = -1
/** the part shown in the piece list (-1: the part of the current piece) and the lessons unfolded there */
let pickDeel = -1
const pickOpen = new Set<number>()

// ---------- echo exercises in the piece list (wish of David, 2026-12-16) ----------
type EchoItem = { id: string; les: number; page: number; track: number; title: string; echo: Echo }
let echoItems: EchoItem[] = []
let curEcho: string | null = null
// an echo written out in notes (type echo in the index): it opens as a piece, with the notes hidden until asked
let echoPieces: IndexEntry[] = []
let echoScored = false
const revealed = new Set<string>()
const echoAudioMode = () => !!curEcho && !echoScored
// the track of the echo exercise, played with the controls of the practice screen (play, tempo, repeat)
const echoAudio = new Audio()
echoAudio.preload = 'auto'
;(echoAudio as any).preservesPitch = true
let echoTempo = 1
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function echoShowTempo() {
  $('tempoVal').innerHTML = `<b>${Math.round(echoTempo * 100)}%</b><small>van de track</small>`
}
function echoSetTempo(t: number) {
  echoTempo = Math.round(Math.min(1.2, Math.max(0.5, t)) * 100) / 100
  echoAudio.playbackRate = echoTempo
  echoShowTempo()
}
function echoToggle() {
  if (echoAudio.paused) void echoAudio.play()
  else echoAudio.pause()
}
function echoStop() {
  echoAudio.pause()
}
echoAudio.onplay = () => { $('play').classList.add('on'); $('play').setAttribute('aria-label', 'Stoppen') }
echoAudio.onpause = echoAudio.onended = () => { $('play').classList.remove('on'); $('play').setAttribute('aria-label', 'Afspelen') }
echoAudio.ontimeupdate = () => {
  const pos = document.getElementById('echoPos') as HTMLInputElement | null
  if (!pos || !echoAudio.duration) return
  if (document.activeElement !== pos) pos.value = String(Math.round((1000 * echoAudio.currentTime) / echoAudio.duration))
  $('echoTime').textContent = `${fmtTime(echoAudio.currentTime)} / ${fmtTime(echoAudio.duration)}`
}
const isEcho = (x: IndexEntry | EchoItem): x is EchoItem => 'echo' in x
/**
 * Pieces and echo exercises in the order of the book: an echo goes before the first piece of its lesson
 * that comes later in the book (a later page, or the same page with a higher track), else at the end of it.
 */
function bookOrder(): (IndexEntry | EchoItem)[] {
  const out: (IndexEntry | EchoItem)[] = [...allPieces]
  for (const e of echoItems) {
    const later = (p: IndexEntry | EchoItem) => p.les > e.les || (p.les === e.les && ((p.page ?? 0) > e.page || ((p.page ?? 0) === e.page && (p.track ?? 0) > e.track)))
    const i = out.findIndex(later)
    out.splice(i < 0 ? out.length : i, 0, e)
  }
  return out
}

/** Show an echo exercise: as a piece with hidden notes when it is written out, else only the track. */
async function openEcho(id: string) {
  const it = echoItems.find((x) => x.id === id)
  if (!it) return
  const scored = echoPieces.find((p) => p.track === it.track)
  if (scored) {
    $<HTMLSelectElement>('piece').value = scored.id
    await openPiece(scored.id)
    curEcho = id
    echoScored = true
    store.set('hls:last', id)
    $('pickLes').textContent = `${lesName(it.les)} · ${trackNo(it.track)}`
    $('pickTitle').textContent = it.title
    const pane = $('echoPane')
    pane.innerHTML = `${echoCard(it.echo, 0, DEEL, false, 'none')}<button id="revealBtn" class="reveal"></button>`
    bindEcho(pane, [it.echo], player)
    const show = () => {
      const on = revealed.has(id)
      $('score').classList.toggle('hidenotes', !on)
      $('revealBtn').textContent = on ? 'Verberg de noten' : 'Toon de noten (oplossing)'
    }
    $('revealBtn').onclick = () => { if (revealed.has(id)) revealed.delete(id); else revealed.add(id); show() }
    show()
    document.body.classList.add('echo-score')
    return
  }
  player.stop()
  ex.stop(true)
  closePops()
  curEcho = id
  store.set('hls:last', id)
  $('pickLes').textContent = `${lesName(it.les)} · ${trackNo(it.track)}`
  $('pickTitle').textContent = it.title
  const pane = $('echoPane')
  pane.innerHTML = `<h2>Echo-oefening <span class="hint">${lesName(it.les)} · track ${trackNo(it.track)} · blz. ${it.page}</span></h2>${echoCard(it.echo, 0, DEEL, false, 'bar')}`
  bindEcho(pane, [it.echo], player)
  echoScored = false
  document.body.classList.remove('echo-score')
  $('score').classList.remove('hidenotes')
  echoAudio.pause()
  echoAudio.src = echoTrackUrl(it.echo, DEEL)
  echoAudio.playbackRate = echoTempo
  echoAudio.loop = opts.loop
  echoShowTempo()
  const pos = $<HTMLInputElement>('echoPos')
  pos.oninput = () => { if (echoAudio.duration) echoAudio.currentTime = (Number(pos.value) / 1000) * echoAudio.duration }
  $('view-practice').classList.add('echo-mode')
  document.body.classList.add('echo-mode')
}

/** The piece picker: a plain list (no keyboard on a tablet), with a separate search button. */
function bindPicker() {
  const list = $('pickList'), input = $<HTMLInputElement>('q'), items = $('qResults')
  const close = () => { list.hidden = true; $('pickBtn').setAttribute('aria-expanded', 'false'); input.value = '' }
  const fill = () => {
    const q = input.value.trim()
    const cur = curEcho ?? $<HTMLSelectElement>('piece').value
    const curLes = [...allPieces, ...echoItems].find((p) => p.id === cur)?.les ?? 1
    const item = (p: IndexEntry | EchoItem, where = false) => {
      const at = where ? `${lesName(p.les)} · ` : ''
      if (isEcho(p)) return `<button class="it echoit ${p.id === cur ? 'cur' : ''}" role="option" data-id="${p.id}"><i class="dot echo"></i><span class="tr">${trackNo(p.track)}</span>${p.title}<small>${at}blz. ${p.page}</small></button>`
      const st = statusOf(p.id)
      return `<button class="it ${p.id === cur ? 'cur' : ''}" role="option" data-id="${p.id}"><i class="dot s${st}"></i><span class="tr">${trackNo(p.track)}</span>${p.title}<small>${at}${STATUS[st][0]}</small></button>`
    }
    const ok = (p: IndexEntry | EchoItem) => pickFilter < 0 || (!isEcho(p) && statusOf(p.id) === pickFilter)
    $('pickFilt').innerHTML = [[-1, 'Alle'] as const, ...STATUS.map((x, i) => [i, x[0]] as const)]
      .map(([v, l]) => `<button data-v="${v}" class="${pickFilter === v ? 'on' : ''}">${l}</button>`).join('')
    // search and a status filter look through all parts, with the part and lesson next to every piece
    if (q || pickFilter >= 0) {
      const r = (q ? searchPieces(q) : bookOrder()).filter(ok)
      $('pickNav').innerHTML = ''
      items.innerHTML = r.length ? r.map((p) => item(p, true)).join('') : `<div class="none">${q ? 'Geen stuk gevonden' : 'Geen stukken met deze status'}</div>`
      return
    }
    // SPEC §4.1: homework of this week, a row of parts, a row of lessons, only the open lesson unfolded
    if (pickDeel < 0) pickDeel = deelOf(curLes)
    if (!pickOpen.size) pickOpen.add(curLes)
    const all = bookOrder()
    const delen = [...new Set(all.map((p) => deelOf(p.les)))]
    const lessen = [...new Set(all.filter((p) => deelOf(p.les) === pickDeel).map((p) => p.les))]
    $('pickNav').innerHTML = (delen.length > 1 ? `<div class="drow">${delen.map((d) => `<button data-deel="${d}" class="${d === pickDeel ? 'on' : ''}">Deel ${d}</button>`).join('')}</div>` : '')
      + `<div class="lrow">${lessen.map((l) => `<button data-les="${l}" class="${pickOpen.has(l) ? 'on' : ''}">${inDeel(l)}</button>`).join('')}</div>`
    let h = ''
    const plan = loadPlan()
    const hw = plan ? plan.pieces.map((id) => allPieces.find((p) => p.id === id)).filter((p): p is IndexEntry => !!p) : []
    if (hw.length) h += `<div class="grp">Huiswerk deze week</div>${hw.map((p) => item(p, true)).join('')}`
    for (const l of lessen) {
      const ps = all.filter((p) => p.les === l)
      const known = ps.filter((p) => !isEcho(p) && statusOf(p.id) === STATUS.length - 1).length
      const n = ps.filter((p) => !isEcho(p)).length
      const openL = pickOpen.has(l)
      h += `<button class="grp lesh ${openL ? 'open' : ''}" data-les="${l}" id="lesh-${l}">Les ${inDeel(l)}<small>${n} stuk${n === 1 ? '' : 'ken'}${known ? ` · ${known} gekend` : ''}</small><b>${openL ? '▾' : '▸'}</b></button>`
      if (openL) h += ps.map((p) => item(p)).join('')
    }
    items.innerHTML = h || '<div class="none">Geen stukken</div>'
  }
  const open = (search: boolean) => {
    closePops()
    $('qRow').hidden = !search
    list.hidden = false
    pickDeel = -1
    pickOpen.clear()
    $('pickBtn').setAttribute('aria-expanded', 'true')
    fill()
    if (search) input.focus()
    else items.querySelector('.it.cur')?.scrollIntoView({ block: 'center' })
  }
  const pick = (id: string) => {
    close()
    if (echoItems.some((x) => x.id === id)) { void openEcho(id).then(() => showView('practice')); return }
    if (allPieces.some((p) => p.id === id)) { $<HTMLSelectElement>('piece').value = id; void openPiece(id).then(() => showView('practice')) }
  }
  $('pickBtn').onclick = () => (list.hidden || !$('qRow').hidden ? open(false) : close())
  $('searchBtn').onclick = () => (list.hidden || $('qRow').hidden ? open(true) : close())
  $('pickFilt').onclick = (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) { pickFilter = Number(b.dataset.v); fill() } }
  input.oninput = fill
  input.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const b = items.querySelector<HTMLButtonElement>('.it'); if (b) pick(b.dataset.id!) }
    if (e.key === 'Escape') close()
    if (e.key === 'ArrowDown') items.querySelector<HTMLButtonElement>('.it')?.focus()
  }
  items.onclick = (e) => {
    const h = (e.target as HTMLElement).closest<HTMLButtonElement>('.lesh')
    if (h) { const l = Number(h.dataset.les); if (!pickOpen.delete(l)) pickOpen.add(l); fill(); return }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.it'); if (b) pick(b.dataset.id!)
  }
  $('pickNav').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!b) return
    if (b.dataset.deel) { pickDeel = Number(b.dataset.deel); pickOpen.clear(); const first = bookOrder().find((p) => deelOf(p.les) === pickDeel); if (first) pickOpen.add(first.les); fill(); items.scrollTop = 0; return }
    const l = Number(b.dataset.les); pickOpen.clear(); pickOpen.add(l); fill()
    $('lesh-' + l)?.scrollIntoView({ block: 'start' })
  }
  items.onkeydown = (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    e.preventDefault()
    const btns = [...items.querySelectorAll<HTMLButtonElement>('.it')]
    btns[Math.max(0, Math.min(btns.length - 1, btns.indexOf(b) + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus()
  }
  document.addEventListener('pointerdown', (e) => { if (!list.hidden && !(e.target as HTMLElement).closest('#picker')) close() })
}

// ---------- popovers of the option groups and the status ----------
let openPop: string | null = null
function closePops() {
  document.querySelectorAll<HTMLElement>('.pop').forEach((p) => (p.hidden = true))
  document.querySelectorAll('.chip.open').forEach((c) => c.classList.remove('open'))
  openPop = null
}
function showPop(name: string, anchor: HTMLElement) {
  const was = openPop
  closePops()
  if (was === name) return
  if (name === 'status') renderStatusPop()
  if (name === 'oef') renderExPop()
  const pop = $(`pop-${name}`)
  pop.hidden = false
  openPop = name
  anchor.classList.add('open')
  const r = anchor.getBoundingClientRect()
  const w = pop.offsetWidth, h = pop.offsetHeight
  const left = Math.max(6, Math.min(r.left, innerWidth - w - 8))
  let top = r.bottom + 8
  if (top + h > innerHeight - 6) top = Math.max(6, r.top - h - 8)
  pop.style.left = `${left}px`
  pop.style.top = `${top}px`
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

// ---------- persisted per-piece data ----------
interface Stored {
  custom: Phrase[]
  progress: Record<string, { color?: string; best?: number; count?: number }>
  marks: number[]
  /** where David stands with the piece: 0 nieuw .. 4 gekend (set by hand; the app only suggests) */
  status?: number
  /** last playing speed used for this piece (taken over on another device) */
  tempo?: number
  /** last chosen phrase: 'all' or 'start-end' */
  sel?: string
}
// counts and the last passes are in the statistics per device (store.ts), not here
const load = (id: string): Stored => ({ custom: [], progress: {}, marks: [], ...store.getJson<Partial<Stored>>(`hls:${id}`, {}) })
const save = (id: string, s: Stored) => store.set(`hls:${id}`, s)
const settingsKey = 'hls:settings'

// ---------- app state ----------
let piece: Piece // with the solo written in (solo editor)
let basePiece: Piece // as in the content
let baseXml = ''
let lessons: Lesson[] = []
let stored: Stored
let labels: string[] = []
let sel = { a: 0, b: 0, key: 'all' }
let tapStart: number | null = null // playOrder index of first tap
let wakeLock: any = null

const layers: LayerOptions = { rhythm: false, names: false, fingering: 'special', colorSpecial: true, bookLayout: false, flow: true, zoom: 48, beats: 'beats', numbers: true, articulation: false, dynamics: false, unrolled: false, duetVoice: 1 }
const opts: PlayOptions = {
  source: 'track', tempo: 0.7, barClick: false, rhythmClick: false, barVolume: 0.7, rhythmVolume: 0.6,
  synthVolume: 0.8, countIn: true, countInBars: 0, loop: true, rhythmOnly: false, partner: true, partnerVolume: 0.7, voice: 'synth',
}
function loadSettings() {
  const st = store.getJson<{ opts?: Partial<PlayOptions>; layers?: Partial<LayerOptions> }>(settingsKey, {})
  Object.assign(opts, st.opts || {})
  Object.assign(layers, st.layers || {})
}
loadSettings()
// the recordings of the chosen trumpet sound: loaded at the first touch (an audio context needs a gesture)
document.addEventListener('pointerdown', () => void player.loadVoice(opts.voice), { once: true, capture: true })
const persistSettings = () => store.set(settingsKey, { opts: { ...opts, countIn: countInManual }, layers })
/**
 * The count-in as David last set it by hand. It holds for a phrase too (wish of David, 2026-12-16: time to get
 * from the play button to the trumpet); the player counts a phrase in before its first pass only, the repeats
 * follow without a count-in (wish of 2026-12-15).
 */
let countInManual = opts.countIn
function setCountInFor(_whole: boolean) {
  opts.countIn = countInManual
  $<HTMLInputElement>('countIn').checked = opts.countIn
}

const score = new ScoreView($('score'))
const countView = new CountView($('count'))
const player = new Player()
player.voiceOf = () => opts.voice // a tapped note (tab Les, vingerzettingen) sounds in the chosen trumpet sound
const pieceCache = new Map<string, Piece>()
const fetchPiece = async (id: string): Promise<Piece> => {
  if (!pieceCache.has(id)) pieceCache.set(id, await fetch(`content/${dirOf(id)}/${id}.json`).then((r) => r.json()))
  return pieceCache.get(id)!
}
const clock = new PracticeClock((id, ms) => store.updateMyStats(id, (s) => (s.secs += ms / 1000)))
const lessonView = new LessonView($('view-lesson'), player)
const todayView = new TodayView($('view-today'), fetchPiece)
let activeTask: { task: Task; plan: WeekPlan } | null = null

// ---------- solo editor (SPEC §4.16) ----------
const soloKey = (id: string) => `hls:solo:${id}`
/**
 * The piece as shown: with the solo written in, and written out in playing order when the option
 * "Uitgeklapt" is on (not while editing a solo: the editor works on the measures of the book).
 */
async function buildShown(solo: Solo) {
  let ap = applySolo(basePiece, baseXml, solo)
  // a duet: the cursor follows the voice David plays (the staves stay put), the app plays the other one
  if (ap.piece.partner?.length && layers.duetVoice === 2) ap = { ...ap, piece: playVoice2(ap.piece) }
  labels = orderLabels(ap.piece)
  const un = layers.unrolled && !editor.on && !ex.mode ? unroll(ap.piece, ap.xml) : ap
  piece = un.piece
  await score.load(piece, un.xml)
  player.setPiece(piece)
}
/** Write the solo into the piece and the score, and draw again. */
async function showSolo(solo: Solo) {
  if (player.state.playing) stop()
  await buildShown(solo)
  render()
}
const editor = new SoloEditor({
  base: () => basePiece,
  shown: () => piece,
  commit: async (solo) => { store.set(soloKey(basePiece.id), solo); await showSolo(solo) },
  learned: async () => {
    const les = allPieces.find((x) => x.id === basePiece.id)?.les ?? basePiece.les // with the part in the hundreds (deel.ts)
    const ps = await Promise.all(allPieces.filter((p) => p.les <= les).map((p) => fetchPiece(p.id)))
    return learnedTones(ps, lessons.filter((l) => l.les <= les).flatMap((l) => (l.newNotes ?? []).map((n) => n.note)))
  },
  setEditing: (m) => {
    score.editing = m
    if (m) { stop(); closePops() }
    if (layers.unrolled) void showSolo(editor.solo)
    else render()
  },
  select: (id) => score.setEditSelection(id),
})

// ---------- special exercises on the score (SPEC §4.11) ----------
const ex = new ExerciseView({
  piece: () => piece,
  score,
  preview: (midi) => player.preview(midi, 0.7),
  changed: (m) => {
    stop(); closePops()
    if (m && editor.on) editor.stop()
    syncChips()
    void showSolo(editor.solo) // the exercises use the score as written (not unrolled)
  },
}, $('exBar'))

const tapper = new Tapper(player, score, $('tapBar'))
// for the tests (.tests/duet.mjs): the notes of the pass being played and the current quarter
;(window as any).__hlsTapDebug = () => { const tl = player.timeline; return tl ? { notes: tl.notes.filter((n) => n.attack).map((n) => ({ id: n.id, t: n.t })), q: tapper.now() } : null }

function renderExPop() {
  const pop = $('pop-oef')
  const list = ex.available(piece)
  pop.innerHTML = `<h4>Opdrachten</h4>` + list.map((x) => `<button class="exopt ${ex.mode === x.mode ? 'on' : ''}" data-m="${x.mode}"><b>${x.title}</b>${x.book ? '<em>uit het boek</em>' : ''}<small>${x.sub}</small></button>`).join('')
    + (ex.mode ? '<button class="exopt stop" data-m=""><b>Stoppen</b></button>' : '')
  pop.querySelectorAll<HTMLButtonElement>('button.exopt').forEach((b) => (b.onclick = () => {
    const m = b.dataset.m as 'names' | 'commas' | ''
    closePops()
    if (!m) ex.stop()
    else { if (ex.mode) ex.stop(true); ex.start(m) }
  }))
}

// ---------- views ----------
type View = 'today' | 'practice' | 'lesson'
function showView(v: View) {
  if (v !== 'practice') { stop(); echoStop(); if (editor.on) editor.stop(); ex.stop(true) }
  document.querySelectorAll('.view').forEach((e) => e.classList.toggle('on', e.id === `view-${v}`))
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === v))
  document.body.classList.toggle('in-practice', v === 'practice')
  localStorage.setItem('hls:view', v)
  if (v === 'practice' && piece) clock.open(piece.id)
  else clock.close()
  if (v === 'today') todayView.show()
  if (v === 'lesson') void lessonView.show()
  if (v === 'practice') render()
}

async function startTask(task: Task, plan: WeekPlan) {
  if (task.kind === 'echo') {
    activeTask = { task, plan }
    await openEcho(`echo-${task.echoTrack}`)
    $('taskTitle').textContent = task.title
    $('taskDetail').textContent = task.detail
    $('taskBar').hidden = false
    showView('practice')
    return
  }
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
  if (task.kind === 'opdracht' && task.exercise) ex.start(task.exercise)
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
  store.migrate()
  if (DEMO) {
    // the demo: no sync (there is no account), a mark that this is the demo and a way to log in
    $('syncDot').hidden = true
    $('demoBadge').hidden = false
    document.body.classList.add('demo')
  } else {
    sync.onStatus.push((st) => { $('syncDot').className = `sync-${st}`; $('syncDot').title = st === 'offline' ? 'Niet gesynchroniseerd (geen verbinding)' : st === 'ok' ? 'Gesynchroniseerd met je andere toestellen' : 'Synchroniseren…' })
    await sync.initialSync()
  }
  loadSettings()
  countInManual = opts.countIn
  if (!DEMO) {
    sync.startSync()
    void flushFeedback()
    sync.onRemote.push(remoteChanged)
  }
  // every part of the book that is built (content/delen.json); lessons and tracks get the part in the hundreds
  const dirs: string[] = DEMO ? [DEEL] : await fetch('content/delen.json').then((r) => r.json()).then((d) => d.delen).catch(() => [DEEL])
  const idx: { pieces: IndexEntry[] } = { pieces: [] }
  const lessen: { lessen: Lesson[] } = { lessen: [] }
  for (const dir of dirs) {
    const off = offset(deelNo(dir))
    const ix: { pieces: IndexEntry[] } = await fetch(`content/${dir}/index.json`).then((r) => r.json()).catch(() => ({ pieces: [] }))
    const ls: { lessen: Lesson[] } = await fetch(`content/${dir}/lessen.json`).then((r) => r.json()).catch(() => ({ lessen: [] }))
    for (const p of ix.pieces) {
      pieceDir.set(p.id, dir)
      idx.pieces.push({ ...p, dir, deel: deelNo(dir), les: p.les + off, track: p.track == null ? null : p.track + off })
    }
    for (const l of ls.lessen) lessen.lessen.push({ ...l, les: l.les + off, echo: l.echo?.map((e) => ({ ...e, track: e.track + off })) })
  }
  echoPieces = idx.pieces.filter((p) => p.type === 'echo')
  allPieces = idx.pieces.filter((p) => p.type !== 'echo')
  lessons = lessen.lessen
  bindPicker()
  lessonView.deel = DEEL
  lessonView.setData(lessen.lessen, allPieces)
  echoItems = lessen.lessen.flatMap((l) => (l.echo ?? []).map((e) => ({ id: `echo-${e.track}`, les: l.les, page: e.page, track: e.track, title: 'Echo-oefening', echo: e })))
  todayView.setData(lessen.lessen, allPieces)
  lessonView.onOpenPiece = (id) => { $<HTMLSelectElement>('piece').value = id; void openPiece(id).then(() => showView('practice')) }
  todayView.onStartTask = (t, plan) => void startTask(t, plan)
  todayView.onOpenLesson = (les) => { showView('lesson'); void lessonView.show(les) }
  todayView.onOffline = (msg) => void makeOffline(idx.pieces, msg)
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => (b.onclick = () => showView(b.dataset.view as View)))
  $('taskDone').onclick = () => finishTask(true)
  $('taskBack').onclick = () => finishTask(false)
  const selEl = $<HTMLSelectElement>('piece')
  selEl.innerHTML = idx.pieces
    .map((p) => `<option value="${p.id}">${lesName(p.les)}${p.track ? ` · Track ${trackNo(p.track)}` : ''} · ${p.title}</option>`)
    .join('')
  const last = store.getRaw('hls:last')
  if (last && idx.pieces.some((p) => p.id === last)) selEl.value = last
  selEl.onchange = () => openPiece(selEl.value)
  bindControls()
  await openPiece(selEl.value)
  if (last && echoItems.some((x) => x.id === last)) await openEcho(last)
  const v = (new URLSearchParams(location.search).get('view') || localStorage.getItem('hls:view') || 'today') as View
  showView(v)
}

let sourceBefore: PlayOptions['source'] | null = null
async function openPiece(id: string) {
  player.stop()
  if (curEcho) { echoStop(); curEcho = null; if (!echoScored) setTempo(opts.tempo) }
  echoScored = false
  document.body.classList.remove('echo-score')
  $('score').classList.remove('hidenotes')
  $('view-practice').classList.remove('echo-mode')
  document.body.classList.remove('echo-mode')
  ex.stop(true)
  store.set('hls:last', id)
  const [p, xml] = await Promise.all([
    fetchPiece(id),
    fetch(`content/${dirOf(id)}/${id}.musicxml`).then((r) => r.text()),
  ])
  basePiece = p
  baseXml = xml
  const solo = store.getJson<Solo>(soloKey(id), {})
  editor.setPiece(p, solo)
  stored = load(id)
  const entry = allPieces.find((x) => x.id === id)
  $('pickLes').textContent = entry ? `${lesName(entry.les)}${entry.track ? ` · ${trackNo(entry.track)}` : ''}` : ''
  $('pickTitle').textContent = entry?.title ?? id
  score.userMarks = new Set(stored.marks)
  await buildShown(solo)
  // a listening or clapping exercise opens with only the book track; the next piece gets the old choice back
  if (trackOnly(p) && player.canUseTrack()) { sourceBefore ??= opts.source; opts.source = 'track' }
  else if (sourceBefore) { opts.source = sourceBefore; sourceBefore = null }
  syncSource()
  if (stored.tempo) opts.tempo = stored.tempo
  const want = stored.sel
  selectWhole()
  syncControls()
  render()
  // the phrase last chosen for this piece (also on another device)
  const ph = want && want !== 'all' ? allPhrases().find((x) => `${x.start}-${x.end}` === want) : null
  if (ph) selectPhrase(ph)
  if (document.body.classList.contains('in-practice')) clock.open(id)
}

/** Data changed on another device (sync.ts): show it, but never in the middle of playing. */
let remotePending = new Set<string>()
function remoteChanged(keys: string[]) {
  keys.forEach((k) => remotePending.add(k))
  if (!player.state.playing) applyRemote()
}
function applyRemote() {
  const keys = [...remotePending]
  remotePending = new Set()
  if (!keys.length) return
  if (keys.includes(settingsKey)) {
    const tempo = opts.tempo // the speed belongs to the piece
    const wasUnrolled = layers.unrolled
    loadSettings()
    opts.tempo = tempo
    countInManual = opts.countIn
    if (piece) {
      setCountInFor(sel.key === 'all'); syncControls()
      if (layers.unrolled !== wasUnrolled) void showSolo(editor.solo)
      else render()
    }
  }
  if (piece && keys.includes(`hls:${piece.id}`)) {
    stored = load(piece.id)
    score.userMarks = new Set(stored.marks)
    if (stored.tempo && stored.tempo !== opts.tempo) setTempo(stored.tempo)
    renderPhrases()
    showProgress()
    render()
  }
  if (piece && keys.includes(soloKey(piece.id))) {
    editor.solo = store.getJson<Solo>(soloKey(piece.id), {})
    void showSolo(editor.solo).then(() => editor.show())
  }
  if (keys.some((k) => k === 'hls:week' || k === 'hls:weeks') && $('view-today').classList.contains('on')) todayView.show()
  if (openPop === 'status') renderStatusPop()
}

function render() {
  if (!piece || !document.body.classList.contains('in-practice')) return
  score.beats.showRhythm = opts.rhythmClick
  // the quiz asks the names: no names, no fingerings and no colours (green/orange/red are the answers)
  const shown = piece.type === 'klapduet' ? { ...layers, rhythm: true } : layers // a klapduet is rhythm only
  score.render(ex.mode === 'names' ? { ...shown, names: false, fingering: 'off', colorSpecial: false } : shown)
  decorate(piece, score)
  tapper.paint()
  applyFocus()
  renderStrip()
  editor.afterRender()
  ex.afterRender()
}

// ---------- selection ----------
function selectWhole() {
  const firstMusic = piece.playOrder.findIndex((mi) => !piece.measures[mi].intro)
  // the whole piece includes the intro when playing with the track
  sel = { a: 0, b: piece.playOrder.length - 1, key: 'all' }
  if (firstMusic < 0) sel.a = 0
  setCountInFor(true)
  if (stored.sel && stored.sel !== 'all') { stored.sel = 'all'; save(piece.id, stored) }
}

function selectPhrase(p: Phrase) {
  sel = { a: p.start, b: p.end, key: `${p.start}-${p.end}` }
  tapStart = null
  setCountInFor(false)
  stored.sel = sel.key
  save(piece.id, stored)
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

/** Phrases a task can refer to (the book's phrases stay available for the week planner). */
function allPhrases(): Phrase[] {
  return [...piece.phrases, ...stored.custom]
}

function renderPhrases() {
  const list = $('phraseList')
  const chip = (label: string, key: string, custom = false) =>
    `<button class="pchip ${sel.key === key ? 'on' : ''}" data-key="${key}">${label}${custom ? ' <span class="x" data-del="' + key + '" aria-label="Verwijder">×</span>' : ''}</button>`
  const shown = [...stored.custom]
  // a phrase chosen by a task of the week plan stays visible while it is selected
  const taskPhrase = piece.phrases.find((p) => `${p.start}-${p.end}` === sel.key && !shown.some((c) => c.start === p.start && c.end === p.end))
  if (taskPhrase) shown.unshift(taskPhrase)
  list.innerHTML = chip('Hele stuk', 'all') + shown.map((p) => chip(p.label, `${p.start}-${p.end}`, p.custom)).join('')
  const cur = shown.find((p) => `${p.start}-${p.end}` === sel.key)
  $('zinLabel').textContent = cur ? cur.label.replace(/^maat /, 'Maat ') : 'Zin'
  document.querySelector('.chip[data-pop="zin"]')?.classList.toggle('sel', sel.key !== 'all')
  list.querySelectorAll<HTMLButtonElement>('button.pchip').forEach((b) => {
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
    tapStart !== null ? `Begin: ${labels[tapStart]}. Tik nu op de laatste maat.` : 'Eigen zin: sleep in de partituur van de beginmaat naar de eindmaat, of tik in de maatnummering op de begin- en de eindmaat. Tik op een maat in de partituur om vanaf daar te spelen. Een zin telt eerst af (zoals ingesteld) en herhaalt daarna zonder aftellen.'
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

/**
 * A tap on a measure in the score plays from there (wish of David, 2026-12-16): to the end of the chosen
 * phrase when the measure is in it, otherwise the whole piece is chosen and it plays to the end.
 * With a repeat in the book, the first time the measure comes (in the phrase) counts.
 */
function playFromMeasure(measureIdx: number) {
  let k = piece.playOrder.findIndex((mi, i) => i >= sel.a && i <= sel.b && mi === measureIdx)
  if (k < 0) {
    k = piece.playOrder.indexOf(measureIdx)
    if (k < 0) return
    selectWhole()
    applyFocus(); renderPhrases(); renderStrip(); showProgress()
  }
  play(k)
}

/** playOrder range of a drag over the score, from the measure where it started to the one under the finger. */
function dragRange(from: number, to: number): [number, number] | null {
  const a = piece.playOrder.indexOf(from)
  if (a < 0) return null
  let b = piece.playOrder.findIndex((mi, i) => i >= a && mi === to)
  if (b < 0) b = piece.playOrder.indexOf(to)
  if (b < 0) return null
  return b < a ? [b, a] : [a, b]
}

/** Dragging over measures makes a phrase of your own (wish of David, 2026-12-16); while dragging it lights up. */
function measureDrag(from: number, to: number | null, done: boolean): boolean {
  if ($<HTMLInputElement>('markMode').checked || editor.on || ex.mode || tapper.on) return false
  const r = to === null ? null : dragRange(from, to)
  if (!done) {
    if (r) score.setFocus(new Set(piece.playOrder.slice(r[0], r[1] + 1))) // the grey of the other measures is enough: no frame (that is for two taps)
    return true
  }
  score.setTapMeasure(null)
  if (!r) { applyFocus(); return true }
  // over the whole piece: "Hele stuk" (only intro measures before it, and up to the last measure played,
  // or over every measure of the book, e.g. to the last measure of a piece that ends with D.C. al Fine)
  const before = piece.playOrder.slice(0, r[0]).every((mi) => piece.measures[mi].intro)
  const covered = new Set(piece.playOrder.slice(r[0], r[1] + 1))
  if (before && (r[1] === piece.playOrder.length - 1 || piece.measures.every((m, mi) => m.intro || covered.has(mi)))) {
    tapStart = null
    selectWhole()
    afterSelect()
    return true
  }
  tapStart = r[0]
  tapOrderIndex(r[1])
  return true
}

// ---------- verloop: the blocks of the piece (SPEC §4.6) ----------
function renderFlow() {
  const el = $('flow')
  if (!piece || layers.flow === false || !hasFlow(piece) || editor.on) { el.hidden = true; el.innerHTML = ''; return }
  const blocks = flowBlocks(piece)
  el.hidden = false
  el.innerHTML = blocks.map((b, i) => {
    const arrow = i === 0 ? '' : `<span class="fa${b.how ? ' j' : ''}">${b.how ? `${b.how} ` : ''}→</span>`
    const range = b.from === b.to ? b.from : `${b.from}–${b.to}`
    const cls = ['fb', b.label === 'Intro' ? 'intro' : '', b.how === 'D.C.' || b.how === 'D.S.' ? 'dcds' : '', b.how === 'Coda' ? 'coda' : '',
      sel.key !== 'all' && b.b >= sel.a && b.a <= sel.b ? 'insel' : ''].join(' ')
    return `${arrow}<button class="${cls}" data-a="${b.a}" data-b="${b.b}" title="Speel vanaf maat ${b.from}"><b>${b.label}</b><small>${range}</small></button>`
  }).join('')
  el.querySelectorAll<HTMLButtonElement>('button.fb').forEach((btn) => (btn.onclick = () => playFromOrder(Number(btn.dataset.a))))
  markFlow(player.state.playing ? player.state.k : -1)
}
/** The block being played lights up. */
function markFlow(k: number) {
  document.querySelectorAll<HTMLElement>('#flow .fb').forEach((b) => b.classList.toggle('cur', k >= Number(b.dataset.a) && k <= Number(b.dataset.b)))
}
/** Play from a play-order index: inside the chosen phrase to its end, otherwise the whole piece. */
function playFromOrder(k: number) {
  if (k < sel.a || k > sel.b) { selectWhole(); applyFocus(); renderPhrases(); renderStrip(); showProgress() }
  play(k)
}

// ---------- strip (play order with the measure numbers) ----------
function renderStrip() {
  renderFlow()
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
  const st = stored.status ?? 0
  const b = $('statusBtn')
  b.querySelector('.dot')!.className = `dot s${st}`
  b.querySelector('.stxt')!.textContent = STATUS[st][0]
  b.title = `Status van dit stuk: ${STATUS[st][0]}`
}

/** A next status the app suggests from the last passes; David confirms it with one tap. */
function suggestStatus(): { to: number; why: string } | null {
  const st = stored.status ?? 0
  const plays = store.totalStats(piece.id).plays
  const last = plays.slice(-3)
  const pct = (t: number) => `${Math.round(t * 100)}%`
  if (last.length === 3 && st <= 2 && last.every((p) => !p.r && p.t >= 1)) return { to: 3, why: `Je speelde dit stuk de laatste 3 keer op vol tempo.` }
  if (last.length === 3 && st <= 1 && last.every((p) => !p.r && p.t >= 0.65 && p.t <= 0.85)) return { to: 2, why: `Je speelde dit stuk de laatste 3 keer traag (${pct(last[2].t)}).` }
  if (st === 0 && plays.length) return { to: 1, why: plays.some((p) => p.r) ? 'Je oefende het ritme van dit stuk.' : 'Je bent met dit stuk begonnen.' }
  return null
}

function renderStatusPop() {
  const st = stored.status ?? 0
  const sug = suggestStatus()
  const tot = store.totalStats(piece.id)
  const count = tot.count
  const plays = tot.plays
  const tempos = plays.filter((p) => !p.r).map((p) => p.t).sort((a, b) => a - b)
  const usual = tempos.length ? ` · meestal op ${Math.round(tempos[Math.floor(tempos.length / 2)] * 100)}%` : ''
  const pop = $('pop-status')
  pop.innerHTML = `<h4>Waar sta je met dit stuk?</h4><div class="stsel">${STATUS.map(([n, d], i) => `<button data-v="${i}" class="${st === i ? 'on' : ''}"><i class="dot s${i}"></i>${n}<small>${d}</small></button>`).join('')}</div>`
    + (sug ? `<div class="suggest">Voorstel: <b>${STATUS[sug.to][0]}</b>. ${sug.why}<br><button data-v="${sug.to}">Zet op ${STATUS[sug.to][0]}</button></div>` : '')
    + `<div class="stats"><div><b>${fmtDuration(tot.secs + clock.pending() / 1000)}</b><small>oefentijd</small></div><div><b>${count}×</b><small>geoefend</small></div>${usual ? `<div><b>${usual.replace(' · meestal op ', '')}</b><small>meestal</small></div>` : ''}</div>`
    + (DEMO ? '' : `<button class="fbbtn wide" id="stFb">Fout in dit stuk melden</button>`)
  pop.querySelector<HTMLButtonElement>('#stFb')?.addEventListener('click', () => {
    closePops()
    const entry = allPieces.find((p) => p.id === piece!.id)
    if (entry) openFeedback(entry.les, allPieces.filter((p) => p.les === entry.les).map((p) => ({ id: p.id, title: p.title })), entry.id)
  })
  pop.querySelectorAll<HTMLButtonElement>('button[data-v]').forEach((b) => (b.onclick = () => {
    stored.status = Number(b.dataset.v)
    save(piece.id, stored)
    showProgress()
    closePops()
  }))
}

/** The option chips show a dot when something in their group is on. */
function syncChips() {
  const on: Record<string, boolean> = {
    lagen: layers.rhythm || layers.names || layers.beats !== 'off',
    weerg: layers.numbers || layers.articulation || layers.dynamics || layers.unrolled,
    fing: layers.fingering !== 'off' || $<HTMLInputElement>('markMode').checked,
    metro: opts.barClick || opts.rhythmClick,
    oef: !!ex.mode || !!piece?.exercises?.length, // the book asks something for this piece
    duet: layers.duetVoice === 2 || tapper.on,
  }
  document.querySelectorAll<HTMLElement>('.chip[data-pop]').forEach((c) => c.classList.toggle('on', !!on[c.dataset.pop!]))
}

function setTempo(t: number) {
  opts.tempo = Math.round(Math.min(1.2, Math.max(0.4, t)) * 100) / 100
  $('tempoVal').innerHTML = `<b>${Math.round(opts.tempo * 100)}%</b><small>♩ = ${Math.round(player.bpm * opts.tempo)}</small>`
  player.update({ tempo: opts.tempo })
  persistSettings()
  if (piece && stored && stored.tempo !== opts.tempo) { stored.tempo = opts.tempo; save(piece.id, stored) }
}

// ---------- playback ----------
function play(from = sel.a) {
  void player.loadVoice(opts.voice) // the chosen recordings (also chosen on another device); already there = nothing
  player.start(from, sel.b, opts)
  tapper.reset()
  score.beats.setTicks(player.visTicks)
  $('play').classList.add('on')
  $('play').setAttribute('aria-label', 'Stoppen')
  try { (navigator as any).wakeLock?.request('screen').then((w: any) => (wakeLock = w)).catch(() => {}) } catch { /* */ }
}
function stop() {
  player.stop()
  $('play').classList.remove('on')
  $('play').setAttribute('aria-label', 'Afspelen')
  wakeLock?.release?.(); wakeLock = null
  if (remotePending.size) window.setTimeout(applyRemote, 0)
}

player.onState = (s) => {
  score.setCurrent(s.noteId)
  $('where').textContent = s.playing ? (s.counting ? 'Aftellen…' : labels[s.k] ?? '') : ''
  // the number of the measure being played lights up above the staff
  score.beats.setCurrentMeasure(s.playing ? piece.playOrder[s.k] : null)
  markFlow(s.playing ? s.k : -1)
  document.querySelectorAll('#strip .box.cur').forEach((e) => e.classList.remove('cur'))
  if (s.playing) document.querySelector(`#strip .box[data-k="${s.k}"]`)?.classList.add('cur')
  if (!s.playing) { stop(); if (ex.mode) ex.afterRender() }
}
// visible metronome: beats on the staff and the "Tel 1 2 3" display while counting in
player.onClock = (q) => {
  tapper.clock(q)
  score.beats.update(q)
  countView.update(player.visTicks, q)
}
player.onLoop = () => {
  tapper.reset()
  score.beats.setTicks(player.visTicks) // the repeat of a phrase has no count-in
  store.updateMyStats(piece.id, (s) => { s.count++; s.plays.push({ t: opts.tempo, r: opts.rhythmOnly, at: Date.now() }) })
  if (openPop === 'status') renderStatusPop()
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
  seg('countBars', String(opts.countInBars ?? 0), (v) => { opts.countInBars = Number(v); persistSettings(); if (player.state.playing) play() })
  seg('lFing', layers.fingering, (v) => { layers.fingering = v as LayerOptions['fingering']; persistSettings(); syncChips(); render() })
  const chk = (id: string, get: () => boolean, set: (v: boolean) => void) => {
    const el = $<HTMLInputElement>(id)
    el.checked = get()
    el.onchange = () => { set(el.checked); persistSettings(); syncChips() }
  }
  chk('lRhythm', () => layers.rhythm, (v) => { layers.rhythm = v; opts.rhythmOnly = v; player.update({ rhythmOnly: v }); render() })
  chk('lNames', () => layers.names, (v) => { layers.names = v; render() })
  // Belgian (do re mi) or international (c d e) note names: everywhere in the app, kept per account
  $('lNamesEx').textContent = notation() === 'letters' ? 'c d e' : 'do re mi'
  seg('lNotation', notation(), (v) => {
    store.set(NOTATION_KEY, v)
    $('lNamesEx').textContent = v === 'letters' ? 'c d e' : 'do re mi'
    render()
    if ($('view-lesson').classList.contains('on')) void lessonView.show()
  })
  chk('lNums', () => layers.numbers, (v) => { layers.numbers = v; render() })
  chk('lArtic', () => layers.articulation, (v) => { layers.articulation = v; render() })
  chk('lDynamiek', () => layers.dynamics, (v) => { layers.dynamics = v; render() })
  chk('lFlow', () => layers.flow !== false, (v) => { layers.flow = v; persistSettings(); renderFlow(); render() })
  chk('lUnroll', () => layers.unrolled, (v) => { layers.unrolled = v; void showSolo(editor.solo) })
  chk('lBeats', () => layers.beats !== 'off', (v) => { layers.beats = v ? (layers.beats === 'off' ? 'beats' : layers.beats) : 'off'; render() })
  chk('lOffbeats', () => layers.beats === 'offbeats', (v) => { layers.beats = v ? 'offbeats' : 'beats'; render() })
  chk('barClick', () => opts.barClick, (v) => player.update({ barClick: (opts.barClick = v) }))
  chk('rhythmClick', () => opts.rhythmClick, (v) => { player.update({ rhythmClick: (opts.rhythmClick = v) }); render() })
  chk('countIn', () => opts.countIn, (v) => { opts.countIn = countInManual = v })
  chk('loop', () => opts.loop, (v) => { player.update({ loop: (opts.loop = v) }); echoAudio.loop = v })
  const rng = (id: string, get: () => number, set: (v: number) => void) => {
    const el = $<HTMLInputElement>(id)
    el.value = String(get())
    el.oninput = () => { set(Number(el.value)); persistSettings() }
  }
  rng('barVol', () => opts.barVolume, (v) => player.update({ barVolume: (opts.barVolume = v) }))
  rng('rhythmVol', () => opts.rhythmVolume, (v) => player.update({ rhythmVolume: (opts.rhythmVolume = v) }))
  rng('synthVol', () => opts.synthVolume, (v) => player.update({ synthVolume: (opts.synthVolume = v) }))
  $('voiceSel').innerHTML = VOICES.map((v) => `<button data-v="${v.id}" role="radio">${v.label}</button>`).join('')
  seg('voiceSel', opts.voice ?? 'synth', (v) => {
    opts.voice = v as Voice
    player.update({ voice: opts.voice })
    persistSettings()
    if (v === 'synth') { player.preview(72); return }
    $('voiceMsg').textContent = 'Klank laden…'
    void player.loadVoice(opts.voice).then(() => { $('voiceMsg').textContent = 'Klaar. Zo klinkt de trompet nu.'; player.preview(72) })
  })
  $<HTMLInputElement>('markMode').onchange = syncChips
  // duet / klapduet
  const duet = !!basePiece?.partner?.length
  $('duetChip').hidden = !duet
  $('tapOpt').hidden = basePiece?.type !== 'klapduet'
  $('duetTitle').textContent = basePiece?.type === 'klapduet' ? 'Klapduet' : 'Duet'
  if (!duet || basePiece.type !== 'klapduet') tapper.on = false
  seg('duetVoice', String(layers.duetVoice ?? 1), (v) => { layers.duetVoice = v === '2' ? 2 : 1; persistSettings(); syncChips(); void showSolo(editor.solo) })
  chk('partnerOn', () => opts.partner !== false, (v) => player.update({ partner: (opts.partner = v) }))
  rng('partnerVol', () => opts.partnerVolume ?? 0.7, (v) => player.update({ partnerVolume: (opts.partnerVolume = v) }))
  chk('tapOn', () => tapper.on, (v) => { tapper.on = v; score.swallowClicks = v; $('tapBar').hidden = !v; tapper.reset() })
  $('tapBar').hidden = !tapper.on
  score.swallowClicks = tapper.on
  setTempo(opts.tempo)
  renderPhrases()
  showProgress()
  syncChips()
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
      sourceBefore = null // chosen by hand: keep it
      persistSettings()
      if (player.state.playing) play()
    }
  $('play').onclick = () => (echoAudioMode() ? echoToggle() : player.state.playing ? stop() : play())
  $('helpBtn').onclick = () => openHelp(DEMO)
  $('tempoDown').onclick = () => (echoAudioMode() ? echoSetTempo(echoTempo - 0.05) : setTempo(opts.tempo - 0.05))
  $('tempoUp').onclick = () => (echoAudioMode() ? echoSetTempo(echoTempo + 0.05) : setTempo(opts.tempo + 0.05))
  document.querySelectorAll<HTMLButtonElement>('.chip[data-pop]').forEach((c) => (c.onclick = () => showPop(c.dataset.pop!, c)))
  $('statusBtn').onclick = () => showPop('status', $('statusBtn'))
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement
    if (openPop && !t.closest('.pop') && !t.closest('.chip') && !t.closest('#statusBtn')) closePops()
  })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePops() })
  // practice time: every action keeps the session going (scroll by the app itself does not count)
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'change']) document.addEventListener(ev, () => clock.action(), { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? clock.visible() : clock.hidden()))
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
    playFromMeasure(measureIdx)
  }
  score.onEditTap = (hit) => editor.tap(hit)
  // klapduet: tapping along (button, anywhere on the score, or Enter) while it plays
  const tap = (e: Event) => { if (tapper.on && player.state.playing) { e.preventDefault(); tapper.tap() } }
  $('tapBtn').addEventListener('pointerdown', tap)
  $('score').addEventListener('pointerdown', tap)
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && tapper.on) tap(e) })
  $('soloChip').onclick = () => { ex.stop(true); if (editor.on) editor.stop(); else void editor.start() }
  score.onMeasureClick = (mi) => { if (!$<HTMLInputElement>('markMode').checked) playFromMeasure(mi) }
  score.onMeasureDrag = measureDrag
  let rt: number | undefined
  window.addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(render, 250) })
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLButtonElement && e.target !== $('play'))) { e.preventDefault(); $('play').click() }
  })
}

// ---------- offline (PWA) ----------
const secure = location.protocol === 'https:' || location.hostname === 'localhost'
if ('serviceWorker' in navigator && import.meta.env.PROD && secure && !DEMO) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

/** Download every piece, score and track of the part into the service worker cache. */
async function makeOffline(pieces: IndexEntry[], msg: HTMLElement) {
  if (!('caches' in window) || !secure || !navigator.serviceWorker?.controller) {
    msg.textContent = 'Offline gebruik werkt enkel via https (de online versie).'
    return
  }
  await (navigator.storage as any)?.persist?.()
  const dirs = [...new Set([DEEL, ...pieceDir.values()])]
  const urls = [...dirs.flatMap((d) => [`content/${d}/index.json`, `content/${d}/lessen.json`]), ...(DEMO ? [] : ['content/delen.json']), './']
  for (const l of lessons) for (const e of l.echo ?? []) urls.push(echoTrackUrl(e, DEEL))
  if (opts.voice && opts.voice !== 'synth') for (let m = VOICE_RANGE[0]; m <= VOICE_RANGE[1]; m++) urls.push(voiceUrl(opts.voice, m))
  for (const p of pieces) {
    urls.push(`content/${dirOf(p.id)}/${p.id}.json`, `content/${dirOf(p.id)}/${p.id}.musicxml`)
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
