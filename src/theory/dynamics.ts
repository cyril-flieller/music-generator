// The markings a chord level is shown as, from the quietest to full level. Same levels as the markings of a demo score.
const MARKINGS = [
  ['pp', 0.3],
  ['p', 0.45],
  ['mp', 0.6],
  ['mf', 0.72],
  ['f', 0.85],
  ['ff', 1],
] as const

// The marking nearest to a level, from 0 to 1.
export const markingOf = (level: number): string =>
  MARKINGS.reduce((best, m) => (Math.abs(m[1] - level) < Math.abs(best[1] - level) ? m : best))[0]
