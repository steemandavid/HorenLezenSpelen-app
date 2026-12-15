/**
 * The solo editor on the practice screen (SPEC §4.16): tap on the staff of a solo measure to put a
 * note there (height = tone, place = moment); tap the same note again for the next length
 * (whole, half, quarter, eighth, sixteenth). A bar of buttons works on the chosen note.
 */
import type { EditHit } from './score'
import { frac, type Piece } from './types'
import { solfege } from './music'
import {
  type Solo, type Tone, type ToneSet, copyMeasure, cycleLength, diaOf, exampleSolo, fillMeasures, insertNote, isEmpty,
  measureLen, noteAt, removeNote, room, setTone, stepTone, toggleDot, toggleTie, toneAt, toneSet, midiOf,
} from './solo'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const LEN_NAME: Record<number, string> = { 16: 'hele noot', 12: 'gepunteerde halve', 8: 'halve noot', 6: 'gepunteerde kwart', 4: 'kwartnoot', 3: 'gepunteerde achtste', 2: 'achtste', 1: 'zestiende' }

export interface SoloHost {
  /** the piece as in the content (without solo) */
  base(): Piece
  /** the piece as shown (with the solo written in): for the ids of the notes */
  shown(): Piece
  /** a new solo: save, write it into the score and draw again */
  commit(solo: Solo): Promise<void>
  /** every pitch played so far up to this lesson */
  learned(): Promise<Tone[]>
  setEditing(measures: Set<number> | null): void
  select(id: string | null): void
}

export class SoloEditor {
  on = false
  solo: Solo = {}
  private which: ToneSet = 'toonladder'
  private learnedTones: Tone[] = []
  private sel: { mi: number; p: number } | null = null
  private undo: Solo[] = []
  private redo: Solo[] = []
  private copyFrom: number | null = null
  private lastLen = 4
  private msg = ''

  constructor(private host: SoloHost) {
    $('sUp').onclick = () => this.onSel((s, mi, p) => stepTone(s, mi, p, this.tones(), 1))
    $('sDown').onclick = () => this.onSel((s, mi, p) => stepTone(s, mi, p, this.tones(), -1))
    $('sDot').onclick = () => this.onSel((s, mi, p) => {
      const out = toggleDot(s, mi, measureLen(this.host.base(), mi), p)
      if (out === s) this.msg = 'Een punt past hier niet: de noot zou te lang worden.'
      return out
    })
    $('sTie').onclick = () => this.onSel((s, mi, p) => toggleTie(s, mi, p))
    $('sDel').onclick = () => this.onSel((s, mi, p) => { this.sel = null; return removeNote(s, mi, p) })
    $('sDelM').onclick = () => this.onSel((s, mi) => { this.sel = null; return { ...s, [mi]: [] } })
    $('sUndo').onclick = () => { const s = this.undo.pop(); if (s) { this.redo.push(this.solo); void this.set(s, false) } }
    $('sRedo').onclick = () => { const s = this.redo.pop(); if (s) { this.undo.push(this.solo); void this.set(s, false) } }
    $('sCopy').onclick = () => {
      if (!this.sel) { this.msg = 'Tik eerst een noot aan in de maat die je wilt kopiëren.'; this.show(); return }
      this.copyFrom = this.copyFrom === null ? this.sel.mi : null
      this.show()
    }
    $('sExample').onclick = () => {
      if (!isEmpty(this.solo) && !confirm('Je solo vervangen door een voorbeeld?')) return
      this.sel = null
      void this.set(exampleSolo(this.host.base(), this.tones()))
    }
    $('sClear').onclick = () => {
      if (isEmpty(this.solo) || !confirm('De hele solo wissen?')) return
      this.sel = null
      void this.set({})
    }
    $('sDone').onclick = () => this.stop()
    $('soloTones').onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]')
      if (!b) return
      this.which = b.dataset.v as ToneSet
      this.show()
    }
  }

  /** A new piece is open: its solo (from storage) and the default tone set. */
  setPiece(piece: Piece, solo: Solo) {
    if (this.on) this.stop()
    this.solo = solo
    this.which = piece.tones?.length ? 'boek' : 'toonladder'
    this.undo = []; this.redo = []; this.sel = null; this.copyFrom = null
    $('soloChip').hidden = !fillMeasures(piece).length
  }

  async start() {
    this.on = true
    this.learnedTones = await this.host.learned()
    $('soloBar').hidden = false
    $('soloChip').classList.add('editing')
    document.body.classList.add('solo-editing')
    this.host.setEditing(new Set(fillMeasures(this.host.base())))
    this.msg = ''
    this.show()
  }

  stop() {
    this.on = false
    this.sel = null
    this.copyFrom = null
    $('soloBar').hidden = true
    $('soloChip').classList.remove('editing')
    document.body.classList.remove('solo-editing')
    this.host.setEditing(null)
  }

  tones(): Tone[] {
    return toneSet(this.which, this.host.base(), this.learnedTones)
  }

  /** After the score was drawn again: mark the chosen note. */
  afterRender() {
    if (!this.on) return
    this.host.select(this.selId())
  }

  private selId(): string | null {
    if (!this.sel) return null
    const { mi, p } = this.sel
    return this.host.shown().notes.find((n) => n.measure === mi && Math.round(frac(n.pos) * 4) === p)?.id ?? null
  }

  private async set(solo: Solo, keepHistory = true) {
    if (keepHistory) { this.undo.push(this.solo); this.redo = []; if (this.undo.length > 100) this.undo.shift() }
    this.solo = solo
    await this.host.commit(solo)
    this.show()
  }

  private onSel(f: (s: Solo, mi: number, p: number) => Solo) {
    this.msg = ''
    if (!this.sel) { this.msg = 'Tik eerst een noot aan.'; this.show(); return }
    const out = f(this.solo, this.sel.mi, this.sel.p)
    if (out === this.solo) { this.show(); return }
    void this.set(out)
  }

  /** A tap on the staff of a solo measure. */
  tap(hit: EditHit) {
    this.msg = ''
    const base = this.host.base()
    const mi = hit.mi
    const len = measureLen(base, mi)
    if (this.copyFrom !== null) {
      const from = this.copyFrom
      this.copyFrom = null
      if (mi !== from && measureLen(base, from) === len) {
        this.sel = null
        void this.set(copyMeasure(this.solo, from, mi))
      } else this.show()
      return
    }
    const tone = toneAt(this.tones(), hit.dia, base.key)
    if (!tone) return
    // which note or rest the tap is in: the room between two of them is split halfway
    const its = hit.items
    const bounds = [hit.x0, ...its.slice(1).map((it, i) => (its[i].right + it.left) / 2), hit.x1]
    let i = its.findIndex((_, k) => hit.x < bounds[k + 1])
    if (i < 0) i = its.length - 1
    const it = its[i]
    if (it?.note) {
      const n = noteAt(this.solo, mi, it.p)
      if (!n) return
      const same = diaOf(n) === hit.dia || midiOf(n) === tone.midi
      const chosen = this.sel?.mi === mi && this.sel.p === n.p
      this.sel = { mi, p: n.p }
      if (same && chosen) {
        const out = cycleLength(this.solo, mi, len, n.p)
        this.lastLen = noteAt(out, mi, n.p)?.d ?? this.lastLen
        void this.set(out)
      } else if (!same) void this.set(setTone(this.solo, mi, n.p, tone))
      else { this.host.select(this.selId()); this.show() }
      return
    }
    // a rest (or an empty measure): the place in it decides the moment, on the grid of the last length
    const rp = it ? it.p : 0, rd = it ? it.d : len
    const lo = it ? bounds[i] : hit.x0, hi = it ? bounds[i + 1] : hit.x1
    const f = Math.max(0, Math.min(0.999, (hit.x - lo) / Math.max(1, hi - lo)))
    let p = rp + Math.floor(f * rd)
    p -= p % this.lastLen
    if (p < rp) p = rp
    const r = insertNote(this.solo, mi, len, p, this.lastLen, tone)
    if (!r.note) return
    this.sel = { mi, p: r.note.p }
    void this.set(r.solo)
  }

  /** The bar: tone set, the chosen note, the room left in its measure, and hints. */
  show() {
    if (!this.on) return
    const base = this.host.base()
    $('soloTones').querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === this.which)
      if (b.dataset.v === 'boek') b.hidden = !base.tones?.length
    })
    $('soloToneList').textContent = this.tones().map((t) => solfege({ step: t.s, alter: t.a })).join(' ')
    const n = this.sel ? noteAt(this.solo, this.sel.mi, this.sel.p) : null
    for (const id of ['sUp', 'sDown', 'sDot', 'sTie', 'sDel', 'sDelM', 'sCopy']) $<HTMLButtonElement>(id).disabled = !n
    $<HTMLButtonElement>('sUndo').disabled = !this.undo.length
    $<HTMLButtonElement>('sRedo').disabled = !this.redo.length
    $('sTie').classList.toggle('on', !!n?.t)
    $('sCopy').classList.toggle('on', this.copyFrom !== null)
    let info = 'Tik op de notenbalk in een solomaat om een noot te zetten. Tik nog eens op dezelfde noot voor een andere duur: hele, halve, kwart, achtste, zestiende.'
    if (this.copyFrom !== null) info = `Tik nu op de maat waar de kopie van maat ${base.measures[this.copyFrom].number} moet komen.`
    else if (n && this.sel) {
      const m = base.measures[this.sel.mi]
      const len = measureLen(base, this.sel.mi)
      const used = (this.solo[this.sel.mi] ?? []).reduce((a, x) => a + x.d, 0)
      const beat = 16 / m.beatType
      const free = (len - used) / beat
      info = `${solfege({ step: n.s, alter: n.a })}, ${LEN_NAME[n.d]}${n.t ? ', overgebonden' : ''}. Maat ${m.number}: nog ${free === 0 ? 'geen' : String(free).replace('.', ',')} ${free === 1 ? 'tel' : 'tellen'} vrij.`
      if (room(this.solo[this.sel.mi] ?? [], n.p, len, n) <= n.d && n.d < 16) info += ' Een langere duur past hier niet.'
    }
    $('soloHint').textContent = this.msg || info
    this.msg = ''
  }
}
