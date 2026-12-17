/**
 * Three parts of the book (SPEC §4.1): lessons and tracks start again at 1 in every part. Inside the app a
 * lesson and a track are one number with the part in the hundreds: deel 1 les 5 = 5, deel 2 les 5 = 105,
 * deel 2 track 12 = 112. Deel 1 keeps its numbers, so stored week plans and tasks stay valid. These
 * functions turn such a number back into what the book prints.
 */
export const deelOf = (k: number) => Math.floor(k / 100) + 1
export const inDeel = (k: number) => k % 100
export const offset = (deel: number) => (deel - 1) * 100
/** "deel2" -> 2 (deel1 and the demo -> 1) */
export const deelNo = (dir: string) => Number(/^deel(\d)$/.exec(dir)?.[1] ?? 1)
/** "Les 5", or "D2 · les 5" from deel 2 on */
export const lesName = (k: number) => (k >= 100 ? `D${deelOf(k)} · les ${inDeel(k)}` : `Les ${k}`)
/** the same, in a sentence: "les 5", "deel 2 les 5" */
export const lesText = (k: number) => (k >= 100 ? `deel ${deelOf(k)} les ${inDeel(k)}` : `les ${k}`)
/** the track number as printed in the book */
export const trackNo = (k: number | null | undefined) => (k == null ? '' : String(inDeel(k)))
/** the folder of a part, with the base folder (deel1, or demo) for deel 1 */
export const dirOfDeel = (deel: number, base: string) => (deel === 1 ? base : `deel${deel}`)
