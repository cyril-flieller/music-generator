// The velocity of each dynamic marking of a score, the same one in every demo. ff is full level, the default of a note.
export const DYNAMICS = { ppp: 0.2, pp: 0.3, p: 0.45, mp: 0.6, mf: 0.72, f: 0.85, ff: 1 } as const

export type Dynamic = keyof typeof DYNAMICS

const MARKINGS = Object.entries(DYNAMICS) as [Dynamic, number][]

// The marking nearest to a level, from 0 to 1.
export const markingOf = (level: number): Dynamic =>
  MARKINGS.reduce((best, m) => (Math.abs(m[1] - level) < Math.abs(best[1] - level) ? m : best))[0]

// An accent lifts the level of its note by this factor, up to full level.
export const ACCENT = 1.25

// The lowest level a written note or chord can have, since a level of 0 is silence.
export const MIN_LEVEL = 0.01
