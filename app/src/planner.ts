import { lesName, trackNo } from './deel'
import { letterToMidi } from './music'
import { frac, type Phrase, type Piece } from './types'
import type { Source } from './player'

/**
 * Week planner. Lesson on Thursday (no playing that day); the week runs Friday..Wednesday:
 *   Fri      lesson intro + preparation + rhythm of each piece
 *   Sat-Tue  phrases (hardest first), each phrase twice on different days; chain the whole piece on Tuesday
 *   Wed      dress rehearsal: every piece start to finish at tempo, with the book track
 * Daily budget ~15-20 minutes. Pieces of the previous week that are not yet "gekend" are carried over.
 * The echo exercises of the lesson and the book's exercises with a piece (notennamen, komma's) are
 * tasks of their own from Saturday on (wish of David, 2026-12-16).
 */

export type TaskKind = 'intro' | 'ritme' | 'zin' | 'zin2' | 'ketting' | 'doorspelen' | 'herhaling' | 'echo' | 'opdracht'

export interface Preset {
  rhythm?: boolean
  names?: boolean
  fingering?: 'off' | 'special' | 'all'
  source?: Source
  tempo?: number
  barClick?: boolean
  rhythmClick?: boolean
}

export interface Task {
  id: string
  kind: TaskKind
  title: string
  detail: string
  minutes: number
  pieceId?: string
  phraseKey?: string // "a-b" playOrder range, or "all"
  echoTrack?: number // kind 'echo': the track of the echo exercise (SPEC §4.11)
  exercise?: 'names' | 'commas' // kind 'opdracht': the exercise the book asks for this piece
  preset: Preset
  done: boolean
  moved?: boolean
}

export interface DayPlan {
  date: string // YYYY-MM-DD
  kind: 'voorbereiding' | 'zinnen' | 'generale'
  tasks: Task[]
}

export interface WeekPlan {
  created: string
  lessonDate: string // the Thursday
  les: number
  pieces: string[]
  note: string
  budget: number
  days: DayPlan[]
  skipped?: number // second phrase sessions dropped because days were missed
  /** the day the plan was entered (or moved): days before it were not missed, they were not planned yet */
  startedOn?: string
}

/** Where David stands with a piece (set by hand in the practice screen, SPEC §4.12). */
export const STATUS_NAMES = ['Nieuw', 'Ontdekken', 'Aanleren', 'Verfijnen', 'Gekend']
export const KNOWN = 4
/** A piece of the previous week that is not yet known: it comes back, with a task that fits its status. */
export interface CarryItem { pieceId: string; pieceTitle: string; status: number; piece: Piece }

// ---------- dates ----------
export const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseIso = (s: string): Date => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number): string => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d) }
const DAY_NAMES = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
export const dayName = (s: string): string => DAY_NAMES[parseIso(s).getDay()]

/** Most recent date with the given weekday (0 = Sunday) on or before the given date. */
export function lastWeekday(today: string, weekday: number): string {
  const d = parseIso(today)
  while (d.getDay() !== weekday) d.setDate(d.getDate() - 1)
  return iso(d)
}
/** Most recent Thursday on or before the given date. */
export const lastThursday = (today: string): string => lastWeekday(today, 4)

/**
 * Move a week plan to another lesson date (the date was entered wrong, e.g. the next lesson instead of the one
 * just had): the days follow, the tasks (and what is done) stay.
 */
export function moveLesson(plan: WeekPlan, lessonDate: string) {
  plan.lessonDate = lessonDate
  plan.days.forEach((d, i) => (d.date = addDays(lessonDate, i + 1)))
}

// ---------- estimates ----------
function pieceSeconds(p: Piece, tempo = 1): number {
  const tm = p.audio?.timemap
  if (tm && tempo === 1) return tm.end - (tm.countIn?.start ?? 0)
  const quarters = p.playOrder.reduce((s, mi) => s + frac(p.measures[mi].length), 0)
  const bpm = p.tempo ?? tm?.bpm ?? 90
  return (quarters * 60) / (bpm * tempo)
}

/** Higher = harder. Uses accidentals, new notes, rhythm (dots, short notes, syncopes) and slurs. */
export function phraseDifficulty(p: Piece, ph: Phrase): number {
  const newMidi = p.newNotes.map(letterToMidi)
  const measures = new Set(p.playOrder.slice(ph.start, ph.end + 1))
  let score = 0
  for (const n of p.notes) {
    if (!measures.has(n.measure)) continue
    const pos = frac(n.pos), dur = frac(n.dur)
    if (n.alter !== 0) score += 1
    if (newMidi.includes(n.midi)) score += 2
    if (dur < 0.5) score += 0.5 // sixteenths
    if ([1.5, 0.75, 3].includes(dur)) score += 1 // dotted values
    if (pos % 1 !== 0 && dur >= 1) score += 1.5 // syncope: starts between beats, lasts over the beat
    if (n.slurStart) score += 0.5
    if (n.staccato) score += 0.25
  }
  return score / Math.max(1, measures.size)
}

// ---------- plan ----------
let seq = 0
const tid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`

export function makePlan(opts: {
  lessonDate: string
  les: number
  pieces: Piece[]
  note: string
  carry: CarryItem[]
  budget: number
  /** status of a piece (0 nieuw .. 4 gekend) */
  pieceStatus: (pieceId: string) => number
  /** the echo exercises given as homework (track numbers) */
  echoes?: number[]
}): WeekPlan {
  const { lessonDate, les, pieces, note, carry, budget } = opts
  const dates = [1, 2, 3, 4, 5, 6].map((i) => addDays(lessonDate, i)) // Fri..Wed
  const days: DayPlan[] = dates.map((date, i) => ({
    date, kind: i === 0 ? 'voorbereiding' : i === 5 ? 'generale' : 'zinnen', tasks: [],
  }))
  const load = (d: DayPlan) => d.tasks.reduce((s, t) => s + t.minutes, 0)

  // Friday: intro + rhythm of every piece (preparation pieces played once completely)
  days[0].tasks.push({
    id: tid(), kind: 'intro', title: `${lesName(les)}: nieuwe noten en begrippen`, detail: 'Bekijk, beluister en speel de nieuwe noten.',
    minutes: 3, preset: {}, done: false,
  })
  for (const p of pieces) {
    const prep = ['voorbereiding', 'toonladder'].includes(p.type)
    days[0].tasks.push({
      id: tid(), kind: 'ritme', pieceId: p.id, phraseKey: 'all',
      title: prep ? `${p.title}: rustig doorspelen` : `${p.title}: ritme`,
      detail: prep ? 'Met vingerzetting en notennamen, traag.' : 'Ritmelaag aan: klap of tik mee, daarna op één toon spelen. Maat- en ritmetik aan.',
      minutes: Math.round(1 + (pieceSeconds(p, 0.7) * 2) / 60),
      preset: prep ? { rhythm: false, names: true, fingering: 'all', source: 'synth', tempo: 0.6 }
        : { rhythm: true, source: p.audio?.timemap ? 'track' : 'synth', tempo: 0.7, barClick: true, rhythmClick: true },
      done: false,
    })
  }

  // Sat-Tue: phrases (two sessions each, on different days), hardest first; carry-over first
  type Session = { task: Task; minDay: number }
  const sessions: Session[] = []
  // a piece that is also homework this week gets the full treatment below
  for (const c of carry.filter((c) => !pieces.some((p) => p.id === c.pieceId))) {
    const src: Source = c.piece.audio?.timemap ? 'track' : 'synth'
    const step = c.status <= 1
      ? { what: 'ritme', detail: 'Het ritme: ritmelaag aan, klap of tik mee, daarna op één toon.', tempo: 0.7, preset: { rhythm: true, source: src, tempo: 0.7, barClick: true, rhythmClick: true } }
      : c.status === 2
        ? { what: 'traag', detail: 'Traag (65 tot 85%) met de moeilijke vingerzettingen; verhoog het tempo stap voor stap.', tempo: 0.75, preset: { rhythm: false, names: false, fingering: 'special' as const, source: src, tempo: 0.75 } }
        : { what: 'op tempo', detail: 'Op vol tempo van begin tot einde. Zet de status op Gekend als het zit.', tempo: 1, preset: { rhythm: false, names: false, fingering: 'special' as const, source: src, tempo: 1 } }
    sessions.push({
      minDay: 1,
      task: {
        id: tid(), kind: 'herhaling', pieceId: c.pieceId, phraseKey: 'all',
        title: `${c.pieceTitle}: ${step.what} (vorige week: ${STATUS_NAMES[c.status]})`,
        detail: step.detail, minutes: Math.min(8, Math.round(1 + (pieceSeconds(c.piece, step.tempo) * 2) / 60)),
        preset: step.preset, done: false,
      },
    })
  }
  // the echo exercises and the book's exercises with a piece: early in the week, before the phrases
  for (const track of opts.echoes ?? []) {
    sessions.push({
      minDay: 1,
      task: {
        id: tid(), kind: 'echo', echoTrack: track, title: `Echo-oefening (track ${trackNo(track)})`,
        detail: 'Speel elk stukje na wanneer de trompet op de track zwijgt. Beantwoord daarna de vragen.',
        minutes: 4, preset: {}, done: false,
      },
    })
  }
  for (const p of pieces) {
    for (const e of p.exercises ?? []) {
      const names = e === 'notennamen'
      sessions.push({
        minDay: 1,
        task: {
          id: tid(), kind: 'opdracht', pieceId: p.id, phraseKey: 'all', exercise: names ? 'names' : 'commas',
          title: names ? `${p.title}: notennamen benoemen` : `${p.title}: komma's zetten`,
          detail: names ? 'Een noot licht op: kies de juiste naam. Tot alles groen is.' : 'Tik waar je ademt, vergelijk daarna met het boek.',
          minutes: 3, preset: {}, done: false,
        },
      })
    }
  }
  const phraseList: { p: Piece; ph: Phrase; diff: number }[] = []
  for (const p of pieces) {
    if (['voorbereiding', 'toonladder'].includes(p.type)) continue
    for (const ph of p.phrases) {
      let diff = phraseDifficulty(p, ph)
      // a piece that is further along gets its phrases later (and drops out first when time is short)
      const st = opts.pieceStatus(p.id)
      if (st >= 3) diff -= 3
      if (st >= KNOWN) diff -= 3
      phraseList.push({ p, ph, diff })
    }
  }
  phraseList.sort((a, b) => b.diff - a.diff)
  const track = (p: Piece): Source => (p.audio?.timemap ? 'track' : 'synth')
  phraseList.forEach(({ p, ph }) => {
    const key = `${ph.start}-${ph.end}`
    sessions.push({
      minDay: 1,
      task: {
        id: tid(), kind: 'zin', pieceId: p.id, phraseKey: key, title: `${p.title}, ${ph.label}: noten en vingers`,
        detail: 'Vingerzetting en notennamen aan, traag in een lus. Daarna zonder namen.', minutes: 3,
        preset: { rhythm: false, names: true, fingering: 'special', source: 'synth', tempo: 0.6, barClick: true }, done: false,
      },
    })
  })
  phraseList.forEach(({ p, ph }) => {
    const key = `${ph.start}-${ph.end}`
    sessions.push({
      minDay: 2,
      task: {
        id: tid(), kind: 'zin2', pieceId: p.id, phraseKey: key, title: `${p.title}, ${ph.label}: op tempo`,
        detail: 'Verhoog het tempo stap voor stap zolang het lukt.', minutes: 3,
        preset: { rhythm: false, names: false, fingering: 'special', source: track(p), tempo: 0.75 }, done: false,
      },
    })
  })
  for (const p of pieces) {
    if (['voorbereiding', 'toonladder'].includes(p.type)) continue
    sessions.push({
      minDay: 4,
      task: {
        id: tid(), kind: 'ketting', pieceId: p.id, phraseKey: 'all', title: `${p.title}: zinnen aan elkaar`,
        detail: 'Het hele stuk, iets trager dan het boek. Let op het verloop (herhalingen, sprongen).',
        minutes: Math.round(1 + (pieceSeconds(p, 0.85) * 2) / 60),
        preset: { fingering: 'special', source: track(p), tempo: 0.85 }, done: false,
      },
    })
  }
  // greedy placement on Sat(1)..Tue(4) within budget; a second session never on the same day as the first
  const firstDayOf = new Map<string, number>()
  for (const s of sessions) {
    const k = `${s.task.pieceId}:${s.task.phraseKey}`
    let min = s.minDay
    if (s.task.kind === 'zin2' && firstDayOf.has(k)) min = Math.max(min, firstDayOf.get(k)! + 1)
    min = Math.min(min, 4)
    let day = -1
    for (let d = min; d <= 4; d++) if (load(days[d]) + s.task.minutes <= budget) { day = d; break }
    if (day < 0) { // no room: least loaded allowed day
      day = min
      for (let d = min; d <= 4; d++) if (load(days[d]) < load(days[day])) day = d
    }
    days[day].tasks.push(s.task)
    if (s.task.kind === 'zin' || s.task.kind === 'herhaling') firstDayOf.set(k, day)
  }

  // Wednesday: dress rehearsal
  for (const p of pieces) {
    days[5].tasks.push({
      id: tid(), kind: 'doorspelen', pieceId: p.id, phraseKey: 'all', title: `${p.title}: generale repetitie`,
      detail: p.audio?.timemap ? 'Van begin tot einde met de boek-track op 100%, zonder te stoppen. Pas daarna de status van het stuk aan.'
        : 'Van begin tot einde op tempo, zonder te stoppen. Pas daarna de status van het stuk aan.',
      minutes: Math.round(1 + (pieceSeconds(p) * 2) / 60),
      preset: { rhythm: false, names: false, fingering: 'off', source: track(p), tempo: 1 }, done: false,
    })
  }
  return { created: new Date().toISOString(), lessonDate, les, pieces: pieces.map((p) => p.id), note, budget, days }
}

/**
 * Missed days: unfinished tasks of days before `today` are re-planned together with the
 * remaining practice days (today..Tuesday), within the daily budget. Order: intro, rhythm,
 * carry-over, first phrase sessions, chaining, second sessions. A second session is never on the
 * same day as the first. If it does not fit, second sessions are dropped first (counted in `skipped`).
 * Wednesday stays the dress rehearsal (unless it is the only day left).
 */
export function rebalance(plan: WeekPlan, today: string): boolean {
  const past = plan.days.filter((d) => d.date < today && d.date >= (plan.startedOn ?? ''))
  const missed = past.flatMap((d) => d.tasks.filter((t) => !t.done && t.kind !== 'doorspelen'))
  if (!missed.length) return false
  const future = plan.days.filter((d) => d.date >= today)
  if (!future.length) return false
  for (const d of past) d.tasks = d.tasks.filter((t) => t.done || t.kind === 'doorspelen')
  let targets = future.filter((d) => d.kind !== 'generale')
  if (!targets.length) targets = future
  const pending: Task[] = [
    ...missed.map((t) => ({ ...t, moved: true })),
    ...targets.flatMap((d) => d.tasks.filter((t) => !t.done && t.kind !== 'doorspelen')),
  ]
  for (const d of targets) d.tasks = d.tasks.filter((t) => t.done || t.kind === 'doorspelen')
  const rank: Record<TaskKind, number> = { intro: 0, ritme: 1, herhaling: 2, echo: 2, opdracht: 2, zin: 3, ketting: 4, zin2: 5, doorspelen: 6 }
  pending.sort((a, b) => rank[a.kind] - rank[b.kind])
  const load = (d: DayPlan) => d.tasks.filter((t) => !t.done).reduce((s, t) => s + t.minutes, 0)
  const firstDay = new Map<string, number>()
  const overflow: Task[] = []
  for (const t of pending) {
    const key = `${t.pieceId}:${t.phraseKey}`
    const min = t.kind === 'zin2' && firstDay.has(key) ? firstDay.get(key)! + 1 : 0
    let placed = false
    for (let i = min; i < targets.length; i++) {
      if (load(targets[i]) + t.minutes <= plan.budget) {
        targets[i].tasks.push(t)
        if (t.kind === 'zin' || t.kind === 'herhaling') firstDay.set(key, i)
        placed = true
        break
      }
    }
    if (!placed) overflow.push(t)
  }
  // what does not fit: drop second sessions, squeeze the rest onto the least loaded allowed day
  plan.skipped = (plan.skipped ?? 0) + overflow.filter((t) => t.kind === 'zin2').length
  for (const t of overflow.filter((t) => t.kind !== 'zin2')) {
    let best = targets[0]
    for (const d of targets) if (load(d) < load(best)) best = d
    best.tasks.push(t)
  }
  return true
}
