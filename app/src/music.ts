import { getRaw } from './store'
import type { Note, Piece } from './types'

/** Trumpet fingerings by WRITTEN midi pitch (Bb trumpet). */
const FINGERING: Record<number, string> = {
  54: '123', 55: '13', 56: '23', 57: '12', 58: '1', 59: '2',
  60: '0', 61: '123', 62: '13', 63: '23', 64: '12', 65: '1', 66: '2', 67: '0',
  68: '23', 69: '12', 70: '1', 71: '2', 72: '0', 73: '12', 74: '1', 75: '2', 76: '0',
  77: '1', 78: '2', 79: '0', 80: '23', 81: '12', 82: '1', 83: '2', 84: '0',
}

export const fingering = (writtenMidi: number): string => FINGERING[writtenMidi] ?? '?'

const SOLFEGE: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' }
const ACC: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' }

/** The way note names are written: Belgian (do re mi) or international (c d e). A setting, shared by the devices. */
export type Notation = 'solfege' | 'letters'
export const NOTATION_KEY = 'hls:notation'
export const notation = (): Notation => (getRaw(NOTATION_KEY) === 'letters' ? 'letters' : 'solfege')

/** Note name in the chosen notation, e.g. "si♭", "fa♯", or "b♭", "f♯". */
export const solfege = (n: Pick<Note, 'step' | 'alter'>): string =>
  (notation() === 'letters' ? n.step.toLowerCase() : SOLFEGE[n.step]) + ACC[n.alter]

/** "C#4" / "Eb5" -> written midi */
export function letterToMidi(s: string): number | null {
  const m = /^([A-G])(#|b)?(\d)$/.exec(s.trim())
  if (!m) return null
  const semi: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  return 12 * (Number(m[3]) + 1) + semi[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
}

/** Sounding pitch of a Bb trumpet: a major second below written. */
export const sounding = (writtenMidi: number): number => writtenMidi - 2

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12)

export type SpecialReason = 'voorteken' | 'nieuw' | 'zelf'

/** Why a note deserves a fingering hint + colour (or null). */
export function specialReason(n: Note, piece: Piece, userMarks: Set<number>): SpecialReason | null {
  if (userMarks.has(n.midi)) return 'zelf'
  const newMidi = piece.newNotes.map(letterToMidi)
  if (newMidi.includes(n.midi)) return 'nieuw'
  if (n.alter !== 0) return 'voorteken'
  return null
}

const DYN_LEVEL: Record<string, number> = { pp: 0.25, p: 0.35, mp: 0.5, mf: 0.65, f: 0.85, ff: 1 }
export const dynLevel = (mark: string): number => DYN_LEVEL[mark] ?? 0.65
