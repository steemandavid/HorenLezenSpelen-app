export interface Measure {
  idx: number
  number: string
  intro: boolean
  repeatStart: boolean
  repeatEnd: boolean
  ending: number[] | null
  segno: boolean
  toCoda: boolean
  coda: boolean
  fine: boolean
  jump: 'ds' | 'dc' | null
  beats: number
  beatType: number
  breathEnd: boolean
  dynamics: { pos: string; mark: string }[]
  length: string // quarters, as fraction string ("3", "3/2")
  beatsActual: number
  pickup: boolean
  /** a quarter lasts this much of a quarter of the piece's tempo ('2/3': dotted quarter = quarter, header equalbeat) */
  stretch?: string
  fill?: boolean // to be filled in by the player (a solo of your own, SPEC §4.16)
}

export interface Note {
  id: string
  measure: number
  pos: string // quarters from measure start (fraction string)
  dur: string
  step: string
  alter: number
  octave: number
  midi: number // written pitch
  accidental: string | null
  staccato: boolean
  accent: boolean
  tenuto: boolean
  breath: boolean
  tieStart: boolean
  tieStop: boolean
  slurStart: boolean
  slurStop: boolean
  mark?: boolean // `!` in the .hls: the answer of an exercise (`oplossing`), otherwise a thick note
  fermata: boolean
}

export interface Rest {
  id: string // `r<measure>n<index>`, assigned by the app (readRests): the same id as in the score SVG
  measure: number
  pos: string // quarters from measure start
  dur: string
}

export interface Phrase {
  start: number // index into playOrder
  end: number // inclusive
  label: string
  measures: string[]
  custom?: boolean
}

export interface TimeMap {
  countIn: { start: number; beats: number }
  beatPeriod: number
  bpm: number
  starts: number[] // seconds, one per playOrder entry
  end: number
}

export interface Piece {
  id: string
  title: string
  deel: number
  les: number
  track: number | null
  page: number | null
  type: string
  composer: string | null
  key: number
  time: string
  tempo: number | null
  newNotes: string[]
  tones?: string[] // the book's box "you can use these tones" (solo), written pitches like "Eb4"
  exercises?: string[] // what the book asks (SPEC §4.11): 'notennamen', 'kommas', 'oplossing' (marked notes are the answer)
  partner?: Note[] | null // the other voice of a duet or klapduet (same measures; ids `v2n..`)
  voicePart?: number // a duet: the part (0 = top staff) of `notes`, the voice David plays
  measures: Measure[]
  notes: Note[]
  rests?: Rest[] // filled in by the app from the MusicXML (score.ts)
  playOrder: number[]
  phrases: Phrase[]
  audio: { file: string; timemap?: TimeMap } | null
  /** semitones between the printed notes and the book track (-2: the track asks to start a tone lower) */
  trackTranspose?: number | null
}

export interface IndexEntry {
  id: string
  title: string
  deel?: number // the part of the book (SPEC §4.1); `les` and `track` carry it in the hundreds (deel.ts)
  dir?: string // the content folder of its part (set when loading)
  les: number
  track: number | null
  page: number | null
  type: string
  hasSync: boolean
}

export const frac = (s: string): number => {
  const [a, b] = s.split('/')
  return b ? Number(a) / Number(b) : Number(a)
}
