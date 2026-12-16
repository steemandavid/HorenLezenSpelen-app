/**
 * Verloop van het stuk (SPEC §4.6, V2): the course of a piece with repeats, voltas and jumps,
 * as blocks (schematic overview) and as numbered jumps (arrows on the score, drawn in beats.ts).
 *
 * A block is a run of the play order without a jump: a new block starts where the play order
 * leaves the next measure (a repeat, the step to volta 2, D.C./D.S., To Coda) and where the
 * intro ends. Blocks over the same measures get the same letter; one that starts at the same
 * measure, or lies inside an earlier block, gets a prime (A, A′).
 */
import type { Piece } from './types'
import { jumpTaken } from './timeline'

export interface FlowBlock {
  a: number // first play-order index
  b: number // last play-order index
  label: string // "Intro", "A", "A′", "B", ...
  from: string // measure number of the first measure
  to: string // measure number of the last measure
  how: string // how this block is reached: '' (straight on), 'herhaling', 'volta', 'D.C.', 'D.S.', 'Coda'
}

export interface FlowJump {
  n: number // number of the jump, 1, 2, ...
  k: number // play-order index of the measure the jump lands on
  fromMeasure: number // measure index the jump leaves (its end)
  toMeasure: number // measure index it lands on (its start)
  kind: 'herhaling' | 'volta' | 'dc' | 'ds' | 'coda'
}

/** Every place where the play order does not go on to the next measure. */
export function flowJumps(piece: Piece): FlowJump[] {
  const out: FlowJump[] = []
  const order = piece.playOrder
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1], mi = order[k]
    if (mi === prev + 1) continue
    const m = piece.measures[mi]
    const p = piece.measures[prev]
    let kind: FlowJump['kind']
    if (jumpTaken(piece, k)) kind = p.jump === 'ds' ? 'ds' : 'dc'
    else if (m.coda) kind = 'coda'
    else if (m.ending && mi > prev) kind = 'volta'
    else kind = 'herhaling'
    out.push({ n: out.length + 1, k, fromMeasure: prev, toMeasure: mi, kind })
  }
  return out
}

const HOW: Record<FlowJump['kind'], string> = { herhaling: 'herhaling', volta: 'volta', dc: 'D.C.', ds: 'D.S.', coda: 'Coda' }
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function flowBlocks(piece: Piece): FlowBlock[] {
  const order = piece.playOrder
  if (!order.length) return []
  const jumps = new Map(flowJumps(piece).map((j) => [j.k, j]))
  const runs: { a: number; b: number }[] = []
  let a = 0
  for (let k = 1; k <= order.length; k++) {
    const end = k === order.length || jumps.has(k) || piece.measures[order[k]].intro !== piece.measures[order[k - 1]].intro
    if (end) { runs.push({ a, b: k - 1 }); a = k }
  }
  const byRange = new Map<string, string>() // "first-last" measure index -> label
  const bases: { first: number; last: number; letter: string }[] = [] // the measures of each lettered block
  let next = 0
  return runs.map(({ a, b }) => {
    const first = order[a], last = order[b]
    const fm = piece.measures[first]
    const num = (mi: number) => (piece.measures[mi].intro ? 'i' : piece.measures[mi].number)
    let label: string
    if (fm.intro) label = 'Intro'
    else if (byRange.has(`${first}-${last}`)) label = byRange.get(`${first}-${last}`)!
    else {
      // part of an earlier block (the same start, or inside it): a variant of it, A′
      const base = bases.find((x) => first === x.first || (first >= x.first && last <= x.last))
      if (base) label = base.letter + '′'
      else { label = LETTERS[next++ % 26]; bases.push({ first, last, letter: label }) }
    }
    byRange.set(`${first}-${last}`, label)
    const j = jumps.get(a)
    return { a, b, label, from: num(first), to: num(last), how: j ? HOW[j.kind] : '' }
  })
}

/** Does the piece have anything to show: a repeat or a jump. */
export const hasFlow = (piece: Piece) => flowJumps(piece).length > 0
