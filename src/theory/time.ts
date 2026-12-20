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

// The felt beats of a bar: 4 quarters in 4/4, 3 in 3/4, 2 dotted quarters in 6/8.
export const pulseCount = (meter?: Meter): number => METERS[meter ?? DEFAULT_METER].pulses.length

// The length of a felt beat in quarter notes.
export const pulseBeats = (meter?: Meter): number => METERS[meter ?? DEFAULT_METER].pulses[0]

// The meters a catalog entry is written for. An entry without the field is a 4/4 one.
export interface MeterTagged {
  meters?: readonly Meter[]
}

export const ALL_METERS: readonly Meter[] = METER_IDS

export const fitsMeter = (item: MeterTagged, meter?: Meter): boolean =>
  (item.meters ?? [DEFAULT_METER]).includes(meter ?? DEFAULT_METER)

// Free of any meter: it fills the bar whatever its length.
export const isMeterFree = (item: MeterTagged): boolean => METER_IDS.every((m) => fitsMeter(item, m))

// The entries that fit the meter, and the one the scene already holds even when it does not.
export const forMeter = <T extends MeterTagged>(items: Record<string, T>, meter?: Meter, keep?: string) =>
  Object.fromEntries(Object.entries(items).filter(([id, item]) => id === keep || fitsMeter(item, meter))) as Record<
    string,
    T
  >

export const EPS = 1e-6

// Share of a note's length that sounds, the rest is the gap before the next note.
export const LEGATO_WRITTEN = 0.95
export const LEGATO_IMPROV = 0.92
