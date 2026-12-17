import { lesName, trackNo } from './deel'
import type { Lesson } from './lesson'
import {
  addDays, dayName, iso, lastThursday, lastWeekday, makePlan, moveLesson, parseIso, rebalance,
  KNOWN, STATUS_NAMES, type CarryItem, type DayPlan, type Task, type WeekPlan,
} from './planner'
import type { IndexEntry, Piece } from './types'
import * as store from './store'

const KEY = 'hls:week'
const HISTORY = 'hls:weeks'

export const loadPlan = (): WeekPlan | null => store.getJson<WeekPlan | null>(KEY, null)
export const savePlan = (p: WeekPlan) => store.set(KEY, p)

/** Today's date; can be overridden for testing with ?today=YYYY-MM-DD */
export function todayIso(): string {
  const q = new URLSearchParams(location.search).get('today')
  return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : iso(new Date())
}

/** Status of a piece (0 nieuw .. 4 gekend), set in the practice screen. */
const statusOf = (pieceId: string) => store.getJson<{ status?: number }>(`hls:${pieceId}`, {}).status ?? 0

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const fmtDate = (s: string) => {
  const d = parseIso(s)
  return `${dayName(s)} ${d.getDate()}/${d.getMonth() + 1}`
}

export class TodayView {
  private lessons: Lesson[] = []
  private pieces: IndexEntry[] = []
  onStartTask: ((task: Task, plan: WeekPlan) => void) | null = null
  onOpenLesson: ((les: number) => void) | null = null
  onOffline: ((msgEl: HTMLElement) => void) | null = null
  private showForm = false
  private selectedDay: string | null = null

  constructor(private el: HTMLElement, private loadPiece: (id: string) => Promise<Piece>) {}

  setData(lessons: Lesson[], pieces: IndexEntry[]) {
    this.lessons = lessons
    this.pieces = pieces
  }

  show() {
    const plan = loadPlan()
    const today = todayIso()
    if (plan && rebalance(plan, today)) savePlan(plan)
    if (!plan || this.showForm) return this.renderForm(plan, today)
    const weekEnd = addDays(plan.lessonDate, 6)
    if (today > weekEnd) return this.renderForm(plan, today, 'De week is voorbij. Voer het huiswerk van de nieuwe les in.')
    this.renderPlan(plan, today)
  }

  // ---------- plan ----------
  private renderPlan(plan: WeekPlan, today: string) {
    // the lesson day (no playing): the weekday of the lesson entered (usually Thursday)
    const isLessonDay = parseIso(today).getDay() === parseIso(plan.lessonDate).getDay()
    const lessonDay = cap(dayName(plan.lessonDate))
    const dayToShow = this.selectedDay ?? (plan.days.find((d) => d.date === today)?.date ?? (today < plan.days[0].date ? plan.days[0].date : null))
    const day = plan.days.find((d) => d.date === dayToShow) ?? null
    const kindLabel: Record<DayPlan['kind'], string> = {
      voorbereiding: 'Voorbereiding: nieuwe noten en ritme',
      zinnen: 'Zinnen inoefenen',
      generale: 'Generale repetitie: alles doorspelen op tempo',
    }
    const total = (d: DayPlan) => d.tasks.reduce((s, t) => s + t.minutes, 0)
    const doneMin = (d: DayPlan) => d.tasks.filter((t) => t.done).reduce((s, t) => s + t.minutes, 0)
    let html = `<h2>${lesName(plan.les)} <span class="hint">· les op ${fmtDate(plan.lessonDate)} · ±${plan.budget} min per dag</span></h2>`
    if (plan.skipped) html += `<div class="card hint">Door gemiste dagen ${plan.skipped === 1 ? 'is 1 herhaling' : `zijn ${plan.skipped} herhalingen`} van zinnen geschrapt om binnen ±${plan.budget} min per dag te blijven.</div>`
    if (plan.note) html += `<div class="card note-box"><b>Huiswerk / opmerkingen leraar:</b>\n${escapeHtml(plan.note)}</div>`
    if (plan.lessonDate > today) {
      // the date of the next lesson was entered instead of the one just had: the week has not started yet
      const guess = lastWeekday(today, parseIso(plan.lessonDate).getDay())
      html += `<div class="card warn-box">Deze week begint pas op <b>${fmtDate(plan.days[0].date)}</b>, want als lesdatum staat
        <b>${fmtDate(plan.lessonDate)}</b> ingevuld, en die les moet nog komen. Vul de datum in van de les die je <b>net gehad</b> hebt:
        de week begint de dag erna en loopt tot de dag vóór de volgende les.
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <label>Les was op <input type="date" id="fixDate" value="${guess}" max="${today}" /></label>
          <button class="primary" id="fixGo">Week verplaatsen</button></div></div>`
    }
    if (isLessonDay && today === plan.lessonDate) {
      html += `<div class="card rest-day">${lessonDay}: les. <b>Vandaag niet spelen</b> (lippen sparen). Na de les: voer het nieuwe huiswerk in.</div>`
    } else if (isLessonDay && today > plan.lessonDate) {
      html += `<div class="card rest-day">${lessonDay}: les vandaag, <b>niet spelen</b>. Na de les: voer het huiswerk in.
        <div style="margin-top:8px"><button class="primary" id="newWeek">Huiswerk van vandaag invoeren</button></div></div>`
    }
    if (day) {
      const isToday = day.date === today
      html += `<h3>${isToday ? 'Vandaag' : fmtDate(day.date)}${isToday ? ` (${fmtDate(day.date)})` : ''}: ${kindLabel[day.kind]} <span class="hint">· ${total(day)} min</span></h3>`
      if (!day.tasks.length) html += '<p class="hint">Niets gepland.</p>'
      for (const t of day.tasks) {
        html += `<div class="task ${t.done ? 'done' : ''}">
          <input type="checkbox" data-done="${t.id}" ${t.done ? 'checked' : ''} aria-label="Gedaan" />
          <div class="t-main"><div class="t-title">${t.title}${t.moved ? ' <span class="moved">ingehaald</span>' : ''}</div><div class="t-detail">${t.detail}</div></div>
          <span class="t-min">${t.minutes} min</span>
          <button class="start" data-start="${t.id}">${t.done ? 'Opnieuw' : 'Start'}</button></div>`
      }
    }
    html += `<h3>De week</h3><div class="week">${plan.days.map((d) => `
      <div class="day ${d.date === today ? 'today' : ''} ${d.date < today ? 'past' : ''}" data-day="${d.date}">
        <h4>${fmtDate(d.date)}</h4>
        ${d.tasks.map((t) => `<div class="mini ${t.done ? 'done' : ''}">${shortTitle(t)}</div>`).join('')}
        <div class="bar"><div style="width:${total(d) ? Math.round((100 * doneMin(d)) / total(d)) : 0}%"></div></div>
      </div>`).join('')}</div>
      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="secondary" id="newWeek2">Nieuwe week / huiswerk invoeren</button>
        <button class="secondary" id="openLes">${lesName(plan.les)} bekijken</button>
        <button class="secondary" id="offline">Offline beschikbaar maken</button>
        <span class="hint" id="offlineMsg"></span>
      </div>`
    this.el.innerHTML = html
    const find = (id: string) => plan.days.flatMap((d) => d.tasks).find((t) => t.id === id)!
    this.el.querySelectorAll<HTMLInputElement>('[data-done]').forEach((c) => (c.onchange = () => {
      find(c.dataset.done!).done = c.checked; savePlan(plan); this.show()
    }))
    this.el.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((b) => (b.onclick = () => this.onStartTask?.(find(b.dataset.start!), plan)))
    this.el.querySelectorAll<HTMLElement>('[data-day]').forEach((d) => (d.onclick = () => { this.selectedDay = d.dataset.day!; this.show() }))
    this.el.querySelector<HTMLButtonElement>('#fixGo')?.addEventListener('click', () => {
      const d = this.el.querySelector<HTMLInputElement>('#fixDate')!.value
      if (!d || d > today) return
      moveLesson(plan, d)
      plan.startedOn = today
      savePlan(plan)
      this.selectedDay = null
      this.show()
    })
    const nw = () => { this.showForm = true; this.show() }
    this.el.querySelector<HTMLButtonElement>('#newWeek')?.addEventListener('click', nw)
    this.el.querySelector<HTMLButtonElement>('#newWeek2')!.onclick = nw
    this.el.querySelector<HTMLButtonElement>('#openLes')!.onclick = () => this.onOpenLesson?.(plan.les)
    this.el.querySelector<HTMLButtonElement>('#offline')!.onclick = () => this.onOffline?.(this.el.querySelector('#offlineMsg')!)
  }

  // ---------- homework form ----------
  private renderForm(prev: WeekPlan | null, today: string, msg = '') {
    // the lesson just had: the most recent day with the weekday of the last lesson (Thursday at first)
    const lessonDate = prev ? lastWeekday(today, parseIso(prev.lessonDate).getDay()) : lastThursday(today)
    // the lesson after the previous plan (lesson numbers jump from one part to the next: 20 -> 101)
    const keys = [...new Set(this.lessons.map((l) => l.les))].sort((a, b) => a - b)
    const nextLes = prev ? (keys.find((k) => k > prev.les) ?? Math.max(prev.les, ...keys)) : Math.max(...this.pieces.map((p) => p.les))
    const les = Number(this.el.querySelector<HTMLSelectElement>('#hwLes')?.value) || nextLes
    const lesOpts = this.lessons.map((l) => `<option value="${l.les}" ${l.les === les ? 'selected' : ''}>${lesName(l.les)}</option>`).join('')
    const pieces = this.pieces.filter((p) => p.les === les)
    const echoes = this.lessons.find((l) => l.les === les)?.echo ?? []
    const carry = prev ? this.carryItemsSync(prev) : []
    this.el.innerHTML = `
      <h2>Huiswerk invoeren</h2>
      ${msg ? `<p>${msg}</p>` : ''}
      <form class="hw card" onsubmit="return false">
        <label>Datum van de les die je net gehad hebt</label><input type="date" id="hwDate" value="${lessonDate}" max="${today}" />
        <div class="hint">De week begint de dag na de les en loopt tot de dag vóór de volgende les.</div>
        <label>Les</label><select id="hwLes">${lesOpts}</select>
        <label>Opgegeven stukken</label>
        <div class="pieces">${pieces.length ? pieces.map((p) => `<label><input type="checkbox" value="${p.id}" checked /> ${p.title}${p.track ? ` <span class="hint">(track ${trackNo(p.track)})</span>` : ''}</label>`).join('')
          : '<span class="hint">Nog geen stukken van deze les in de app. De planner maakt dan enkel een les-introductie.</span>'}
          ${echoes.map((e) => `<label><input type="checkbox" data-echo="${e.track}" checked /> Echo-oefening <span class="hint">(track ${trackNo(e.track)})</span></label>`).join('')}</div>
        <label>Opmerkingen van de leraar</label><textarea id="hwNote" placeholder="bv. let op legato in maat 7-8; track 95 tegen volgende week op tempo"></textarea>
        <label>Oefentijd per dag (minuten)</label><input type="number" id="hwBudget" min="10" max="60" value="${prev?.budget ?? 18}" />
        ${carry.length ? `<label>Komt terug van vorige week (nog niet gekend)</label><div class="hint">${carry.map((c) => `${c.pieceTitle} (${STATUS_NAMES[c.status]})`).join(' · ')}</div>` : ''}
        <div style="margin-top:14px;display:flex;gap:8px">
          <button class="primary" id="hwGo">Week plannen</button> <span class="err" id="hwErr" role="alert"></span>
          ${prev ? '<button class="secondary" id="hwCancel">Annuleren</button>' : ''}
        </div>
      </form>`
    this.el.querySelector<HTMLSelectElement>('#hwLes')!.onchange = () => this.renderForm(prev, today, msg)
    this.el.querySelector<HTMLButtonElement>('#hwCancel')?.addEventListener('click', () => { this.showForm = false; this.show() })
    this.el.querySelector<HTMLButtonElement>('#hwGo')!.onclick = async () => {
      const date = this.el.querySelector<HTMLInputElement>('#hwDate')!.value || lessonDate
      if (date > today) {
        this.el.querySelector('#hwErr')!.textContent = 'Die datum ligt nog in de toekomst. Vul de datum in van de les die je net gehad hebt (niet die van de volgende les).'
        return
      }
      const ids = [...this.el.querySelectorAll<HTMLInputElement>('.pieces input:checked:not([data-echo])')].map((i) => i.value)
      const echoTracks = [...this.el.querySelectorAll<HTMLInputElement>('.pieces input[data-echo]:checked')].map((i) => Number(i.dataset.echo))
      const loaded = await Promise.all(ids.map((id) => this.loadPiece(id)))
      const plan = makePlan({
        lessonDate: date,
        les: Number(this.el.querySelector<HTMLSelectElement>('#hwLes')!.value),
        pieces: loaded,
        note: this.el.querySelector<HTMLTextAreaElement>('#hwNote')!.value.trim(),
        carry: prev ? await this.carryItems(prev) : [],
        budget: Number(this.el.querySelector<HTMLInputElement>('#hwBudget')!.value) || 18,
        pieceStatus: statusOf,
        echoes: echoTracks,
      })
      plan.startedOn = today
      if (prev) {
        const hist = store.getJson<WeekPlan[]>(HISTORY, [])
        hist.push(prev)
        store.set(HISTORY, hist.slice(-30))
      }
      savePlan(plan)
      this.showForm = false
      this.selectedDay = null
      this.show()
    }
  }

  /** Pieces of the previous week that are not yet "gekend" (shown in the form). */
  private carryItemsSync(prev: WeekPlan): { pieceTitle: string; status: number }[] {
    return prev.pieces
      .map((id) => ({ pieceTitle: this.pieces.find((p) => p.id === id)?.title ?? id, status: statusOf(id) }))
      .filter((c) => c.status < KNOWN)
  }

  private async carryItems(prev: WeekPlan): Promise<CarryItem[]> {
    const out: CarryItem[] = []
    for (const id of prev.pieces) {
      const status = statusOf(id)
      if (status >= KNOWN) continue
      const piece = await this.loadPiece(id)
      out.push({ pieceId: id, pieceTitle: piece.title, status, piece })
    }
    return out
  }
}

function shortTitle(t: Task): string {
  const m: Record<string, string> = { intro: 'Les-intro', ritme: 'Ritme', zin: 'Zin', zin2: 'Zin op tempo', ketting: 'Aan elkaar', doorspelen: 'Generale', herhaling: 'Herhaling', opdracht: 'Opdracht' }
  if (t.kind === 'echo') return `Echo: track ${trackNo(t.echoTrack)}`
  const piece = t.title.split(':')[0].split(',')[0]
  const ph = /maat [^:]+/.exec(t.title)?.[0] ?? ''
  return t.kind === 'intro' ? m.intro : `${m[t.kind]}: ${piece}${ph ? ` ${ph}` : ''}`
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}
