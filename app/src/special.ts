/**
 * Listening and clapping exercises from the book (SPEC §4.11, wish of David 2026-12-17):
 * - `type: klapoefening` (Ritme-klapoefening, Kleur de klap): the rhythm on one line, as in the book
 *   (the other staff lines and the clef are hidden; they stay in the svg, the layers measure with them);
 * - `type: luisterquiz`: which of the printed fragments does the track play? No cursor (it would give
 *   the answer away);
 * - notes marked with `!` in the .hls: with `exercise: oplossing` the answer, coloured only with the
 *   option "Oplossing" (exerciseview.ts); otherwise thick notes ("de dikke noten luid").
 * Both kinds open with only the book track on (the generated trumpet has nothing to add).
 */
import type { Piece } from './types'
import type { ScoreView } from './score'

export const trackOnly = (p: Piece) => p.type === 'klapoefening' || p.type === 'luisterquiz'

/** After every drawing of the score. */
export function decorate(p: Piece, score: ScoreView) {
  const el = document.getElementById('score')!
  const solution = (p.exercises ?? []).includes('oplossing')
  el.classList.toggle('oneline', p.type === 'klapoefening')
  el.classList.toggle('quiz', p.type === 'luisterquiz')
  el.classList.toggle('thick', !solution && p.notes.some((n) => n.mark))
  for (const n of p.notes) if (n.mark) score.noteEl(n.id)?.classList.add('mark')
  if (p.type !== 'klapoefening') return
  // keep only the middle line of every staff
  el.querySelectorAll('g.staff').forEach((st) => {
    const lines = [...st.querySelectorAll(':scope > path')]
      .map((path) => ({ path, y: Number(/^M\s*[-\d.]+\s+([-\d.]+)/.exec(path.getAttribute('d') ?? '')?.[1] ?? NaN) }))
      .filter((x) => !isNaN(x.y))
      .sort((a, b) => a.y - b.y)
    if (lines.length === 5) lines.forEach((x, i) => x.path.classList.toggle('offline', i !== 2))
  })
}
