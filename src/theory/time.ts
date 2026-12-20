export const BEATS_PER_BAR = 4

// beats is the length of a bar in quarter notes, pulses the felt beats of a bar in quarter notes.
export const METERS = {
  '4/4': { beats: 4, pulses: [1, 1, 1, 1] },
  '3/4': { beats: 3, pulses: [1, 1, 1] },
  '6/8': { beats: 3, pulses: [1.5, 1.5] },
} as const satisfies Record<string, { beats: number; pulses: readonly number[] }>

export type Meter = keyof typeof METERS

export const METER_IDS = Object.keys(METERS) as Meter[]

export const DEFAULT_METER: Meter = '4/4'

export const barBeats = (meter?: Meter): number => METERS[meter ?? DEFAULT_METER].beats

export const EPS = 1e-6

// Share of a note's length that sounds, the rest is the gap before the next note.
export const LEGATO_WRITTEN = 0.95
export const LEGATO_IMPROV = 0.92
