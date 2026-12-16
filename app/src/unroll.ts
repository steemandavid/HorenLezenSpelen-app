/**
 * "Partituur uitgeklapt" (SPEC §4.6, uitgerolde versie): every measure as it is played, one after
 * the other: repeats, voltas, D.S./D.C. al Coda and Fine written out in full, without repeat signs
 * or jumps. A small text marks where the book would repeat or jump ("herhaling", "volta 2",
 * "na D.S.", "Coda").
 *
 * The unrolled piece has one measure per entry of the play order, in that order, so a playOrder
 * index k stays the same: phrases, the time map of the track, statistics and the week plan all
 * keep working. Notes get the id `<id>u<k>`. A duet (two parts) is unrolled part by part, the
 * notes of the other voice (`partner`) too; the small texts stand above the top voice only.
 */
import type { Measure, Note, Piece } from './types'
import { jumpTaken } from './timeline'

const JUMP_WORDS = /^\s*(D\.?\s*[SC]\.?|Fine|Coda|To Coda|al Coda|al Fine)/i

/** The short text above the first measure after a repeat or jump, or of a volta ('' = none). */
export function passLabel(piece: Piece, k: number): string {
  const mi = piece.playOrder[k]
  const m = piece.measures[mi]
  if (k === 0) return ''
  const prevMi = piece.playOrder[k - 1]
  const prev = piece.measures[prevMi]
  const jumped = mi !== prevMi + 1
  const parts: string[] = []
  if (jumped) {
    if (jumpTaken(piece, k)) parts.push(prev.jump === 'ds' ? 'na D.S.' : 'na D.C.')
    else if (m.coda) parts.push('Coda')
    else if (mi < prevMi) parts.push('herhaling')
  } else if (m.coda && !prev.coda) parts.push('Coda')
  if (m.ending && (jumped || JSON.stringify(prev.ending) !== JSON.stringify(m.ending))) parts.push(`volta ${m.ending.join(',')}`)
  return parts.join(' · ')
}

export function unroll(piece: Piece, xml: string): { piece: Piece; xml: string } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const parts = [...doc.querySelectorAll('part')]
  if (!parts.length) return { piece, xml }
  const ser = new XMLSerializer()
  parts.forEach((part, pi) => unrollPart(doc, part, piece, pi === 0))
  const measures: Measure[] = piece.playOrder.map((mi, k) => ({
    ...piece.measures[mi],
    idx: k,
    repeatStart: false, repeatEnd: false, segno: false, toCoda: false, coda: false, fine: false, jump: null,
    dynamics: [...piece.measures[mi].dynamics],
  }))
  const spread = (list: Note[]) => {
    const out: Note[] = []
    piece.playOrder.forEach((mi, k) => {
      for (const x of list) if (x.measure === mi) out.push({ ...x, id: `${x.id}u${k}`, measure: k })
    })
    return out
  }
  return {
    piece: { ...piece, measures, notes: spread(piece.notes), partner: piece.partner?.length ? spread(piece.partner) : piece.partner, rests: undefined, playOrder: piece.playOrder.map((_, k) => k) },
    xml: ser.serializeToString(doc),
  }
}

/** One part written out in playing order; `labels`: the small texts of passLabel above it. */
function unrollPart(doc: XMLDocument, part: Element, piece: Piece, labels: boolean) {
  const src = [...part.querySelectorAll(':scope > measure')]
  src.forEach((m) => m.remove())
  const current = new Map<string, string>() // attributes in effect: element name -> its xml
  const ser = new XMLSerializer()
  const n = piece.playOrder.length
  piece.playOrder.forEach((mi, k) => {
    const m = src[mi].cloneNode(true) as Element
    m.setAttribute('number', String(k + 1))
    m.removeAttribute('implicit')
    // no repeat signs, volta brackets, jumps or the book's line breaks
    m.querySelectorAll('barline, print').forEach((e) => e.remove())
    m.querySelectorAll('direction').forEach((d) => {
      const snd = d.querySelector('sound')
      const jump = snd && ['segno', 'coda', 'tocoda', 'dalsegno', 'dacapo', 'fine'].some((a) => snd.hasAttribute(a))
      const sign = d.querySelector('direction-type > segno, direction-type > coda')
      const words = [...d.querySelectorAll('words')].map((w) => w.textContent ?? '').join(' ')
      if (jump || sign || JUMP_WORDS.test(words)) {
        // a tempo in the same direction must stay
        if (snd?.hasAttribute('tempo')) { d.querySelectorAll('direction-type').forEach((t) => t.remove()); d.insertBefore(doc.createElement('direction-type'), snd).innerHTML = '<words> </words>' }
        else d.remove()
      }
    })
    // attributes only where they change (a repeat back to the start would show clef and key again)
    m.querySelectorAll(':scope > attributes').forEach((a) => {
      for (const c of [...a.children]) {
        if (c.tagName === 'measure-style') { c.remove(); continue }
        const x = ser.serializeToString(c)
        if (current.get(c.tagName) === x) c.remove()
        else current.set(c.tagName, x)
      }
      if (!a.children.length) a.remove()
    })
    m.querySelectorAll('note[id]').forEach((e) => e.setAttribute('id', `${e.getAttribute('id')}u${k}`))
    const label = labels ? passLabel(piece, k) : ''
    if (label) {
      const d = doc.createElement('direction')
      d.setAttribute('placement', 'above')
      d.innerHTML = `<direction-type><words font-style="italic" font-size="9">${label}</words></direction-type>`
      const firstNote = m.querySelector(':scope > note')
      m.insertBefore(d, firstNote)
    }
    if (k === n - 1) {
      const b = doc.createElement('barline')
      b.setAttribute('location', 'right')
      b.innerHTML = '<bar-style>light-heavy</bar-style>'
      m.appendChild(b)
    }
    part.appendChild(m)
  })
}
