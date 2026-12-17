/**
 * The bar and the score marks of the special exercises "Noem de notennamen" and "Zet zelf de
 * komma's" (SPEC §4.11). The exercise logic is in exercises.ts.
 */
import type { Note, Piece } from './types'
import type { ScoreView } from './score'
import { solfege } from './music'
import { bookCommas, nameChoices, proposeCommas, quizOrder, writtenNotes } from './exercises'
import * as store from './store'

export type ExMode = 'names' | 'commas' | 'solution'

export interface ExHost {
  piece(): Piece
  score: ScoreView
  preview(midi: number): void
  /** an exercise starts (m) or stops (null): stop playing, draw the score again */
  changed(m: ExMode | null): void
}

const SVGNS = 'http://www.w3.org/2000/svg'
export const commasKey = (id: string) => `hls:commas:${id}`

export class ExerciseView {
  mode: ExMode | null = null
  // notennamen
  private order: Note[] = []
  private i = 0
  private tries = 0
  private result = new Map<string, 'ok' | 'late' | 'bad'>()
  private shuffle = false
  private busy = false
  // komma's
  private mine = new Set<string>()
  private compared = false

  constructor(private host: ExHost, private bar: HTMLElement) {}

  /** What the book asks for this piece, and which exercises can be done with it. */
  available(p: Piece): { mode: ExMode; title: string; sub: string; book: boolean }[] {
    const asks = p.exercises ?? []
    const solution = { mode: 'solution' as ExMode, title: 'Oplossing', sub: 'toont het antwoord uit het boek: de juiste noten gekleurd', book: true }
    // a listening or clapping exercise: only its answer (note names or commas make no sense there)
    if (p.type === 'klapoefening' || p.type === 'luisterquiz') return asks.includes('oplossing') ? [solution] : []
    return [
      ...(asks.includes('oplossing') ? [solution] : []),
      { mode: 'names', title: 'Notennamen', sub: 'noem de notennamen: een noot licht op, kies de naam', book: asks.includes('notennamen') },
      { mode: 'commas', title: "Komma's zetten", sub: 'tik waar je ademt, vergelijk daarna', book: asks.includes('kommas') },
    ]
  }

  start(m: ExMode) {
    const p = this.host.piece()
    this.mode = m
    if (m === 'names') this.resetQuiz()
    else if (m === 'commas') {
      this.mine = new Set(store.getJson<string[]>(commasKey(p.id), []))
      this.compared = false
    }
    this.bar.hidden = false
    document.body.classList.add('exercising')
    this.host.score.onExerciseTap = (e) => this.tap(e)
    this.host.changed(m)
  }

  /** silent: without drawing again (another piece opens, or another view) */
  stop(silent = false) {
    if (!this.mode) return
    this.mode = null
    this.bar.hidden = true
    document.body.classList.remove('exercising')
    this.host.score.onExerciseTap = null
    document.getElementById('score')!.classList.remove('ex-commas', 'ex-names', 'ex-solution')
    if (!silent) this.host.changed(null)
  }

  /** After every drawing of the score: the marks of the exercise. */
  afterRender() {
    const el = document.getElementById('score')!
    el.classList.toggle('ex-commas', this.mode === 'commas')
    el.classList.toggle('ex-names', this.mode === 'names')
    el.classList.toggle('ex-solution', this.mode === 'solution')
    el.querySelectorAll('.exmark').forEach((e) => e.remove())
    if (this.mode === 'names') this.drawQuiz()
    if (this.mode === 'commas') this.drawCommas()
    this.renderBar()
  }

  // ---------- notennamen ----------
  private resetQuiz() {
    this.order = quizOrder(this.host.piece(), this.shuffle)
    this.i = 0
    this.tries = 0
    this.result = new Map()
    this.busy = false
  }

  private get current(): Note | null { return this.order[this.i] ?? null }

  private answer(name: string, btn: HTMLButtonElement) {
    const n = this.current
    if (!n || this.busy) return
    if (name === solfege(n)) {
      this.result.set(n.id, this.tries ? 'late' : 'ok')
      this.host.preview(n.midi)
      this.next()
      return
    }
    this.tries++
    btn.classList.add('wrong')
    if (this.tries >= 2) {
      // second miss: show the name, then go on
      this.result.set(n.id, 'bad')
      this.busy = true
      this.drawQuiz()
      this.host.preview(n.midi)
      window.setTimeout(() => { this.busy = false; this.next() }, 1400)
    } else this.renderBar(true)
  }

  private next() {
    this.i++
    this.tries = 0
    this.drawQuiz()
    this.renderBar()
  }

  private drawQuiz() {
    const sc = this.host.score
    const el = document.getElementById('score')!
    el.querySelectorAll('g.note.qok, g.note.qlate, g.note.qbad').forEach((e) => e.classList.remove('qok', 'qlate', 'qbad'))
    el.querySelectorAll('.exmark').forEach((e) => e.remove())
    for (const [id, r] of this.result) {
      const g = sc.noteEl(id)
      g?.classList.add(`q${r}`)
      if (r === 'bad' && g) this.label(g, solfege(this.host.piece().notes.find((x) => x.id === id)!))
    }
    sc.setCurrent(this.current?.id ?? null)
  }

  /** The name below a note (after a second miss). */
  private label(g: Element, text: string) {
    const m = g.closest('g.measure') as SVGGElement | null
    const st = m && this.host.score.staffOf(m)
    const head = g.querySelector<SVGGraphicsElement>('g.notehead') ?? (g as SVGGraphicsElement)
    if (!m || !st) return
    const b = head.getBBox()
    const t = document.createElementNS(SVGNS, 'text')
    t.setAttribute('class', 'exmark qname')
    t.setAttribute('x', String(b.x + b.width / 2))
    t.setAttribute('y', String(st.bottom + st.ls * 3.2))
    t.setAttribute('text-anchor', 'middle')
    t.setAttribute('font-size', String(st.ls * 2))
    t.textContent = text
    m.appendChild(t)
  }

  // ---------- komma's ----------
  private reference(): { ids: Set<string>; from: string } {
    const p = this.host.piece()
    const book = bookCommas(p)
    // a piece where the book prints commas: those are the answer; else the app's proposal
    if (book.size && !(p.exercises ?? []).includes('kommas')) return { ids: book, from: 'het boek' }
    return { ids: proposeCommas(p), from: 'het voorstel van de app' }
  }

  private drawCommas() {
    const ref = this.compared ? this.reference().ids : new Set<string>()
    const all = new Set([...this.mine, ...ref])
    const notes = writtenNotes(this.host.piece())
    for (const id of all) {
      const cls = !this.compared ? 'mine' : this.mine.has(id) && ref.has(id) ? 'both' : ref.has(id) ? 'ref' : 'only'
      const i = notes.findIndex((n) => n.id === id)
      if (i >= 0) this.comma(notes[i], notes[i + 1], cls)
    }
  }

  /** A comma above the staff, between a note and the next one. */
  private comma(n: Note, next: Note | undefined, cls: string) {
    const sc = this.host.score
    const g = sc.noteEl(n.id)
    const m = g?.closest('g.measure') as SVGGElement | null
    const st = m && sc.staffOf(m)
    if (!g || !m || !st) return
    const box = (e: Element) => (e.querySelector<SVGGraphicsElement>('g.notehead') ?? (e as SVGGraphicsElement)).getBBox()
    const b = box(g)
    let x = b.x + b.width + st.ls * 1.1
    const ng = next && sc.noteEl(next.id)
    if (ng && ng.closest('g.system') === g.closest('g.system')) {
      const nb = box(ng)
      if (nb.x > b.x) x = (b.x + b.width + nb.x) / 2
    }
    const t = document.createElementNS(SVGNS, 'text')
    t.setAttribute('class', `exmark comma ${cls}`)
    t.setAttribute('x', String(x))
    t.setAttribute('y', String(st.top - st.ls * 0.6))
    t.setAttribute('text-anchor', 'middle')
    t.setAttribute('font-size', String(st.ls * 4))
    t.textContent = ','
    m.appendChild(t)
  }

  private saveCommas() {
    store.set(commasKey(this.host.piece().id), [...this.mine])
  }

  /** A tap on the score: in the comma exercise, the comma comes after the note left of the tap. */
  tap(e: MouseEvent): boolean {
    if (!this.mode) return false
    if (this.mode !== 'commas' || this.compared) return true
    const el = document.getElementById('score')!
    const sys = [...el.querySelectorAll('g.system')].find((s) => {
      const r = s.getBoundingClientRect()
      return e.clientY >= r.top - 10 && e.clientY <= r.bottom + 10
    })
    if (!sys) return true
    let best: { x: number; id: string } | null = null
    const ids = new Set(writtenNotes(this.host.piece()).map((n) => n.id)) // not in the intro
    sys.querySelectorAll('g.note').forEach((g) => {
      if (!ids.has(g.id)) return
      const r = (g.querySelector('g.notehead') ?? g).getBoundingClientRect()
      if (r.left <= e.clientX + 6 && (!best || r.left > best.x)) best = { x: r.left, id: g.id }
    })
    const hit = best as { x: number; id: string } | null
    if (!hit) return true
    if (this.mine.has(hit.id)) this.mine.delete(hit.id)
    else this.mine.add(hit.id)
    this.saveCommas()
    this.afterRender()
    return true
  }

  // ---------- the bar ----------
  private renderBar(keepWrong = false) {
    const row = this.bar.querySelector<HTMLElement>('.sbrow')!
    const hint = this.bar.querySelector<HTMLElement>('.shint')!
    const wrong = keepWrong ? new Set([...row.querySelectorAll<HTMLButtonElement>('button.wrong')].map((b) => b.dataset.name)) : new Set()
    const done = `<span class="gap"></span><button data-act="done" class="pri">Klaar</button>`
    if (this.mode === 'names') {
      const n = this.current
      const firstOk = [...this.result.values()].filter((r) => r === 'ok').length
      if (!n) {
        row.innerHTML = `<button data-act="again">Opnieuw</button><button data-act="mix" class="${this.shuffle ? 'on' : ''}">Door elkaar</button>${done}`
        hint.innerHTML = `<span><b>Klaar!</b> ${firstOk} van ${this.order.length} noten meteen juist${firstOk === this.order.length ? '. Proficiat!' : '.'}</span>`
      } else {
        const names = nameChoices(this.host.piece())
        row.innerHTML = names.map((x) => `<button class="nm ${wrong.has(x) ? 'wrong' : ''}" data-name="${x}">${x}</button>`).join('')
          + `<button data-act="mix" class="${this.shuffle ? 'on' : ''}" title="De noten in willekeurige volgorde">Door elkaar</button>${done}`
        hint.innerHTML = `<span>Hoe heet de oplichtende noot?</span><span class="tl">noot ${this.i + 1} van ${this.order.length} · ${firstOk} meteen juist</span>`
      }
    } else if (this.mode === 'solution') {
      row.innerHTML = done
      hint.innerHTML = this.host.piece().type === 'luisterquiz'
        ? '<span>Het gekleurde stukje is het stukje dat je hoort.</span>'
        : '<span>De gekleurde noten zijn de juiste.</span>'
    } else if (this.mode === 'commas') {
      const ref = this.reference()
      if (!this.compared) {
        row.innerHTML = `<button data-act="compare">Vergelijk</button><button data-act="clear" ${this.mine.size ? '' : 'disabled'}>Wis alles</button>${done}`
        hint.innerHTML = `<span>Tik op een noot: de komma (ademen) komt erna. Nog eens tikken haalt hem weg. Waar een rust staat, kan je al ademen.</span><span class="tl">${this.mine.size} komma's</span>`
      } else {
        const both = [...this.mine].filter((id) => ref.ids.has(id)).length
        row.innerHTML = `<button data-act="edit">Verder aanpassen</button>${done}`
        hint.innerHTML = `<span>Je zette ${this.mine.size} komma's, ${both} op dezelfde plaats als ${ref.from} (${ref.ids.size}). `
          + `<i class="k both">,</i> samen <i class="k ref">,</i> enkel ${ref.from === 'het boek' ? 'in het boek' : 'in het voorstel'} <i class="k only">,</i> enkel bij jou.`
          + `${ref.from === 'het boek' ? '' : ' Ademen is ook een kwestie van smaak: een komma vlak ervoor of erna is ook goed.'}</span>`
      }
    }
    row.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => this.act(b)))
  }

  private act(b: HTMLButtonElement) {
    if (b.dataset.name) return this.answer(b.dataset.name, b)
    switch (b.dataset.act) {
      case 'done': return this.stop()
      case 'again': this.resetQuiz(); return this.afterRender()
      case 'mix': this.shuffle = !this.shuffle; this.resetQuiz(); return this.afterRender()
      case 'compare': this.compared = true; return this.afterRender()
      case 'edit': this.compared = false; return this.afterRender()
      case 'clear': this.mine.clear(); this.saveCommas(); return this.afterRender()
    }
  }
}
