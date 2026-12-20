export type FixedBus = 'chords' | 'bass' | 'drums' | 'melody' | 'drone'
export type TrackBus = `track-${number}`
export type Bus = FixedBus | TrackBus

export const BUSES: FixedBus[] = ['chords', 'bass', 'drums', 'melody', 'drone']

export const trackBus = (id: number): TrackBus => `track-${id}`
export const isTrackBus = (bus: string): bus is TrackBus => bus.startsWith('track-')

export const MAX_FX = 4

export type Division = '1/16' | '1/8T' | '1/8' | '1/8.' | '1/4'
export type ReverbSpace = 'room' | 'hall' | 'plate'
export type FilterMode = 'lowpass' | 'highpass' | 'bandpass'
export type EnvelopeMode = 'lowpass' | 'bandpass'
export type EnvelopeDirection = 'up' | 'down'

// Length of each delay division in quarter notes.
export const DIVISION_BEATS: Record<Division, number> = {
  '1/16': 0.25,
  '1/8T': 1 / 3,
  '1/8': 0.5,
  '1/8.': 0.75,
  '1/4': 1,
}

export interface FxParams {
  compressor: { threshold: number; ratio: number; attack: number; release: number }
  drive: { drive: number; tone: number; level: number }
  chorus: { rate: number; depth: number; mix: number }
  delay: { division: Division; feedback: number; tone: number; mix: number }
  filter: { mode: FilterMode; frequency: number; resonance: number }
  tremolo: { rate: number; depth: number }
  eq: { low: number; mid: number; midFreq: number; high: number }
  autopan: { rate: number; depth: number }
  phaser: { rate: number; depth: number; feedback: number; mix: number }
  flanger: { rate: number; depth: number; feedback: number; mix: number }
  pingpong: { division: Division; feedback: number; tone: number; mix: number }
  lofi: { bits: number; tone: number; mix: number }
  wah: { rate: number; depth: number; frequency: number; resonance: number; mix: number }
  envelope: {
    mode: EnvelopeMode
    sensitivity: number
    frequency: number
    range: number
    direction: EnvelopeDirection
    resonance: number
    response: number
    mix: number
  }
  reverb: { space: ReverbSpace; level: number }
}

export type FxType = keyof FxParams

export const FX_TYPES: readonly FxType[] = [
  'compressor',
  'drive',
  'lofi',
  'chorus',
  'flanger',
  'phaser',
  'tremolo',
  'autopan',
  'wah',
  'envelope',
  'delay',
  'pingpong',
  'filter',
  'eq',
  'reverb',
]

export type FxSlot = { [T in FxType]: { id: number; on: boolean; type: T; params: FxParams[T] } }[FxType]
export type FxSlotOf<T extends FxType> = Extract<FxSlot, { type: T }>

// Values are stored in the unit named here. '%' means a 0 to 1 fraction that is shown as a percentage.
// For a 'log' scale the control should map its travel logarithmically, step is the rounding grain of the value.
export type ParamUnit = '' | '%' | 'dB' | 'ms' | 'Hz' | 'x'

export interface NumberParam {
  kind: 'number'
  label: string
  min: number
  max: number
  default: number
  step: number
  unit: ParamUnit
  scale: 'linear' | 'log'
}

export interface EnumParam<V extends string = string> {
  kind: 'enum'
  label: string
  default: V
  options: readonly { value: V; label: string }[]
}

type ParamSpecOf<V> = [V] extends [number] ? NumberParam : [V] extends [string] ? EnumParam<V> : never

export type FxSpec = {
  [T in FxType]: { label: string; params: { [K in keyof FxParams[T]]: ParamSpecOf<FxParams[T][K]> } }
}

const num = (
  label: string,
  min: number,
  max: number,
  def: number,
  step: number,
  unit: ParamUnit = '',
  scale: 'linear' | 'log' = 'linear',
): NumberParam => ({ kind: 'number', label, min, max, default: def, step, unit, scale })

const DIVISION_PARAM: EnumParam<Division> = {
  kind: 'enum',
  label: 'Time',
  default: '1/8.',
  options: [
    { value: '1/16', label: '1/16' },
    { value: '1/8T', label: '1/8T' },
    { value: '1/8', label: '1/8' },
    { value: '1/8.', label: 'Dotted 1/8' },
    { value: '1/4', label: '1/4' },
  ],
}

export const FX_SPEC: FxSpec = {
  compressor: {
    label: 'Compressor',
    params: {
      threshold: num('Threshold', -60, 0, -20, 1, 'dB'),
      ratio: num('Ratio', 1, 20, 4, 0.5, 'x'),
      attack: num('Attack', 1, 100, 10, 1, 'ms', 'log'),
      release: num('Release', 20, 1000, 200, 5, 'ms', 'log'),
    },
  },
  drive: {
    label: 'Drive',
    params: {
      drive: num('Drive', 0, 1, 0.4, 0.01, '%'),
      tone: num('Tone', 500, 16000, 8000, 10, 'Hz', 'log'),
      level: num('Level', -12, 6, 0, 0.5, 'dB'),
    },
  },
  chorus: {
    label: 'Chorus',
    params: {
      rate: num('Rate', 0.1, 8, 0.7, 0.05, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.4, 0.01, '%'),
      mix: num('Mix', 0, 1, 0.5, 0.01, '%'),
    },
  },
  delay: {
    label: 'Delay',
    params: {
      division: DIVISION_PARAM,
      feedback: num('Feedback', 0, 0.9, 0.35, 0.01, '%'),
      tone: num('Tone', 500, 12000, 3500, 10, 'Hz', 'log'),
      mix: num('Mix', 0, 1, 0.3, 0.01, '%'),
    },
  },
  filter: {
    label: 'Filter',
    params: {
      mode: {
        kind: 'enum',
        label: 'Mode',
        default: 'lowpass',
        options: [
          { value: 'lowpass', label: 'Low-pass' },
          { value: 'highpass', label: 'High-pass' },
          { value: 'bandpass', label: 'Band-pass' },
        ],
      },
      frequency: num('Frequency', 40, 18000, 1200, 1, 'Hz', 'log'),
      resonance: num('Resonance', 0.1, 12, 0.7, 0.1, '', 'log'),
    },
  },
  tremolo: {
    label: 'Tremolo',
    params: {
      rate: num('Rate', 0.5, 12, 4, 0.1, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.5, 0.01, '%'),
    },
  },
  eq: {
    label: 'EQ',
    params: {
      low: num('Low', -12, 12, 0, 0.5, 'dB'),
      mid: num('Mid', -12, 12, 0, 0.5, 'dB'),
      midFreq: num('Mid freq', 300, 5000, 1000, 10, 'Hz', 'log'),
      high: num('High', -12, 12, 0, 0.5, 'dB'),
    },
  },
  autopan: {
    label: 'Auto-pan',
    params: {
      rate: num('Rate', 0.1, 10, 1, 0.05, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.7, 0.01, '%'),
    },
  },
  phaser: {
    label: 'Phaser',
    params: {
      rate: num('Rate', 0.05, 5, 0.4, 0.05, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.6, 0.01, '%'),
      feedback: num('Feedback', 0, 0.9, 0.4, 0.01, '%'),
      mix: num('Mix', 0, 1, 0.5, 0.01, '%'),
    },
  },
  flanger: {
    label: 'Flanger',
    params: {
      rate: num('Rate', 0.05, 5, 0.25, 0.05, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.6, 0.01, '%'),
      feedback: num('Feedback', 0, 0.9, 0.5, 0.01, '%'),
      mix: num('Mix', 0, 1, 0.5, 0.01, '%'),
    },
  },
  pingpong: {
    label: 'Ping-pong',
    params: {
      division: DIVISION_PARAM,
      feedback: num('Feedback', 0, 0.9, 0.45, 0.01, '%'),
      tone: num('Tone', 500, 12000, 3500, 10, 'Hz', 'log'),
      mix: num('Mix', 0, 1, 0.3, 0.01, '%'),
    },
  },
  lofi: {
    label: 'Lo-fi',
    params: {
      bits: num('Bits', 2, 12, 8, 1),
      tone: num('Tone', 500, 16000, 6000, 10, 'Hz', 'log'),
      mix: num('Mix', 0, 1, 0.7, 0.01, '%'),
    },
  },
  wah: {
    label: 'Wah',
    params: {
      rate: num('Rate', 0.2, 8, 1.5, 0.05, 'Hz', 'log'),
      depth: num('Depth', 0, 1, 0.7, 0.01, '%'),
      frequency: num('Center', 200, 3000, 800, 10, 'Hz', 'log'),
      resonance: num('Resonance', 1, 15, 5, 0.1, '', 'log'),
      mix: num('Mix', 0, 1, 0.8, 0.01, '%'),
    },
  },
  envelope: {
    label: 'Envelope filter',
    params: {
      mode: {
        kind: 'enum',
        label: 'Mode',
        default: 'lowpass',
        options: [
          { value: 'lowpass', label: 'Low-pass' },
          { value: 'bandpass', label: 'Band-pass' },
        ],
      },
      sensitivity: num('Sensitivity', 0, 1, 0.5, 0.01, '%'),
      frequency: num('Base freq', 60, 4000, 300, 1, 'Hz', 'log'),
      range: num('Range (oct)', 0.5, 5, 3, 0.1),
      direction: {
        kind: 'enum',
        label: 'Direction',
        default: 'up',
        options: [
          { value: 'up', label: 'Up' },
          { value: 'down', label: 'Down' },
        ],
      },
      resonance: num('Resonance', 0.5, 12, 4, 0.1, '', 'log'),
      response: num('Response', 2, 40, 10, 0.5, 'Hz', 'log'),
      mix: num('Mix', 0, 1, 1, 0.01, '%'),
    },
  },
  reverb: {
    label: 'Reverb',
    params: {
      space: {
        kind: 'enum',
        label: 'Space',
        default: 'hall',
        options: [
          { value: 'room', label: 'Room' },
          { value: 'hall', label: 'Hall' },
          { value: 'plate', label: 'Plate' },
        ],
      },
      level: num('Level', 0, 1, 0.3, 0.01, '%'),
    },
  },
}

type AnySpec = NumberParam | EnumParam
const specOf = (type: FxType): Record<string, AnySpec> => FX_SPEC[type].params as Record<string, AnySpec>

export interface FxPreset<T extends FxType = FxType> {
  name: string
  params: FxParams[T]
}

export const FX_PRESETS: { [T in FxType]: readonly FxPreset<T>[] } = {
  compressor: [
    { name: 'Gentle', params: { threshold: -18, ratio: 2, attack: 20, release: 250 } },
    { name: 'Punch', params: { threshold: -24, ratio: 5, attack: 30, release: 120 } },
    { name: 'Squash', params: { threshold: -34, ratio: 12, attack: 5, release: 100 } },
    { name: 'Limiter', params: { threshold: -6, ratio: 20, attack: 1, release: 80 } },
  ],
  drive: [
    { name: 'Warm', params: { drive: 0.2, tone: 6000, level: 0 } },
    { name: 'Crunch', params: { drive: 0.55, tone: 7000, level: -2 } },
    { name: 'Fuzz', params: { drive: 0.95, tone: 4500, level: -5 } },
  ],
  chorus: [
    { name: 'Subtle', params: { rate: 0.5, depth: 0.25, mix: 0.35 } },
    { name: 'Wide', params: { rate: 0.8, depth: 0.6, mix: 0.55 } },
    { name: 'Seasick', params: { rate: 3, depth: 0.9, mix: 0.6 } },
  ],
  delay: [
    { name: 'Slapback', params: { division: '1/16', feedback: 0.1, tone: 4500, mix: 0.25 } },
    { name: 'Dotted', params: { division: '1/8.', feedback: 0.4, tone: 3500, mix: 0.3 } },
    { name: 'Long echo', params: { division: '1/4', feedback: 0.6, tone: 2500, mix: 0.35 } },
  ],
  filter: [
    { name: 'Dark', params: { mode: 'lowpass', frequency: 1800, resonance: 0.7 } },
    { name: 'Thin', params: { mode: 'highpass', frequency: 400, resonance: 0.7 } },
    { name: 'Telephone', params: { mode: 'bandpass', frequency: 1400, resonance: 1.5 } },
  ],
  tremolo: [
    { name: 'Slow', params: { rate: 2, depth: 0.4 } },
    { name: 'Vintage', params: { rate: 5, depth: 0.6 } },
    { name: 'Helicopter', params: { rate: 10, depth: 0.95 } },
  ],
  eq: [
    { name: 'Flat', params: { low: 0, mid: 0, midFreq: 1000, high: 0 } },
    { name: 'Warm', params: { low: 3, mid: -1, midFreq: 800, high: -3 } },
    { name: 'Bright', params: { low: -1, mid: 1, midFreq: 3000, high: 4 } },
    { name: 'Scoop', params: { low: 3, mid: -6, midFreq: 800, high: 3 } },
  ],
  autopan: [
    { name: 'Slow sweep', params: { rate: 0.3, depth: 0.6 } },
    { name: 'Pulse', params: { rate: 2, depth: 0.8 } },
    { name: 'Hard', params: { rate: 4, depth: 1 } },
  ],
  phaser: [
    { name: 'Subtle', params: { rate: 0.35, depth: 0.4, feedback: 0.2, mix: 0.35 } },
    { name: 'Slow', params: { rate: 0.2, depth: 0.7, feedback: 0.3, mix: 0.5 } },
    { name: 'Jet', params: { rate: 0.5, depth: 0.9, feedback: 0.75, mix: 0.6 } },
  ],
  flanger: [
    { name: 'Light', params: { rate: 0.4, depth: 0.5, feedback: 0.3, mix: 0.4 } },
    { name: 'Classic', params: { rate: 0.25, depth: 0.6, feedback: 0.5, mix: 0.5 } },
    { name: 'Metallic', params: { rate: 0.6, depth: 0.4, feedback: 0.8, mix: 0.5 } },
  ],
  pingpong: [
    { name: 'Tight', params: { division: '1/16', feedback: 0.3, tone: 4500, mix: 0.25 } },
    { name: 'Classic', params: { division: '1/8', feedback: 0.45, tone: 3500, mix: 0.3 } },
    { name: 'Dotted', params: { division: '1/8.', feedback: 0.5, tone: 3000, mix: 0.35 } },
    { name: 'Wide echo', params: { division: '1/4', feedback: 0.6, tone: 2500, mix: 0.35 } },
  ],
  lofi: [
    { name: 'Light', params: { bits: 10, tone: 8000, mix: 0.5 } },
    { name: '8-bit', params: { bits: 8, tone: 5000, mix: 0.9 } },
    { name: 'Crushed', params: { bits: 4, tone: 3000, mix: 1 } },
  ],
  wah: [
    { name: 'Slow', params: { rate: 0.8, depth: 0.7, frequency: 700, resonance: 4, mix: 0.8 } },
    { name: 'Quack', params: { rate: 2.5, depth: 0.9, frequency: 900, resonance: 8, mix: 1 } },
    { name: 'Funk', params: { rate: 4, depth: 0.6, frequency: 1200, resonance: 6, mix: 0.9 } },
  ],
  envelope: [
    {
      name: 'Funk bass',
      params: {
        mode: 'lowpass',
        sensitivity: 0.6,
        frequency: 150,
        range: 3,
        direction: 'up',
        resonance: 8,
        response: 12,
        mix: 1,
      },
    },
    {
      name: 'Quack',
      params: {
        mode: 'bandpass',
        sensitivity: 0.7,
        frequency: 300,
        range: 2.5,
        direction: 'up',
        resonance: 6,
        response: 20,
        mix: 0.9,
      },
    },
    {
      name: 'Subtle',
      params: {
        mode: 'lowpass',
        sensitivity: 0.3,
        frequency: 500,
        range: 1.5,
        direction: 'up',
        resonance: 2,
        response: 8,
        mix: 0.6,
      },
    },
    {
      name: 'Down sweep',
      params: {
        mode: 'lowpass',
        sensitivity: 0.5,
        frequency: 2500,
        range: 3,
        direction: 'down',
        resonance: 5,
        response: 6,
        mix: 1,
      },
    },
  ],
  reverb: [
    { name: 'Small room', params: { space: 'room', level: 0.25 } },
    { name: 'Big hall', params: { space: 'hall', level: 0.4 } },
    { name: 'Plate', params: { space: 'plate', level: 0.3 } },
  ],
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function defaultParams<T extends FxType>(type: T): FxParams[T] {
  return Object.fromEntries(Object.entries(specOf(type)).map(([k, s]) => [k, s.default])) as FxParams[T]
}

// Anything that is not a valid value falls back to the default of the param, numbers are clamped to their range.
export function sanitizeParams<T extends FxType>(type: T, raw: unknown): FxParams[T] {
  const given = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const entries = Object.entries(specOf(type)).map(([key, spec]) => {
    const value = given[key]
    if (spec.kind === 'number') {
      return [
        key,
        typeof value === 'number' && Number.isFinite(value) ? clamp(value, spec.min, spec.max) : spec.default,
      ]
    }
    return [key, spec.options.find((o) => o.value === value)?.value ?? spec.default]
  })
  return Object.fromEntries(entries) as FxParams[T]
}

export function newSlot<T extends FxType>(type: T, id: number, on = true): FxSlotOf<T> {
  return { id, on, type, params: defaultParams(type) } as unknown as FxSlotOf<T>
}

export const nextFxId = (fx: readonly FxSlot[]) => Math.max(0, ...fx.map((s) => s.id)) + 1

export const hasReverb = (fx: readonly FxSlot[]) => fx.some((s) => s.type === 'reverb')

export const canAddFx = (fx: readonly FxSlot[], type: FxType) =>
  fx.length < MAX_FX && !(type === 'reverb' && hasReverb(fx))

// The fx helpers below are pure: they return a new list, or the same list when the change is not allowed.
export function addFx(fx: readonly FxSlot[], type: FxType, params?: unknown): FxSlot[] {
  if (!canAddFx(fx, type)) return fx as FxSlot[]
  const slot = newSlot(type, nextFxId(fx))
  if (params !== undefined) slot.params = sanitizeParams(type, params) as never
  return [...fx, slot]
}

export const removeFx = (fx: readonly FxSlot[], id: number): FxSlot[] => fx.filter((s) => s.id !== id)

export function moveFx(fx: readonly FxSlot[], id: number, to: number): FxSlot[] {
  const from = fx.findIndex((s) => s.id === id)
  if (from < 0) return fx as FxSlot[]
  const next = [...fx]
  const [slot] = next.splice(from, 1)
  next.splice(clamp(Math.round(to), 0, next.length), 0, slot)
  return next
}

export const toggleFx = (fx: readonly FxSlot[], id: number, on: boolean): FxSlot[] =>
  fx.map((s) => (s.id === id ? { ...s, on } : s))

export const patchFxParams = (fx: readonly FxSlot[], id: number, patch: Record<string, unknown>): FxSlot[] =>
  fx.map((s) => (s.id === id ? ({ ...s, params: sanitizeParams(s.type, { ...s.params, ...patch }) } as FxSlot) : s))

// Same id, new type, default params. Refused when it would give the channel a second reverb.
export function retypeFx(fx: readonly FxSlot[], id: number, type: FxType): FxSlot[] {
  const current = fx.find((s) => s.id === id)
  if (!current || current.type === type) return fx as FxSlot[]
  if (type === 'reverb' && hasReverb(fx)) return fx as FxSlot[]
  return fx.map((s) => (s.id === id ? newSlot(type, id, s.on) : s))
}

export function applyFxPreset(fx: readonly FxSlot[], id: number, name: string): FxSlot[] {
  const current = fx.find((s) => s.id === id)
  const preset = (FX_PRESETS[current?.type ?? 'drive'] as readonly FxPreset[]).find((p) => p.name === name)
  if (!current || !preset) return fx as FxSlot[]
  return fx.map((s) => (s.id === id ? ({ ...s, params: { ...preset.params } } as FxSlot) : s))
}

export interface Channel {
  volume: number
  muted: boolean
  pan: number
  fx: FxSlot[]
}

export interface Mix {
  master: number
  masterMuted: boolean
  channels: Record<FixedBus, Channel> & Partial<Record<TrackBus, Channel>>
}

const preset = <T extends FxType>(type: T, id: number, patch: Partial<FxParams[T]>): FxSlotOf<T> =>
  ({ id, on: true, type, params: { ...defaultParams(type), ...patch } }) as unknown as FxSlotOf<T>

const fixedChannels = (): Record<FixedBus, Channel> => ({
  chords: { volume: 1, muted: false, pan: 0, fx: [preset('reverb', 1, { space: 'room', level: 0.2 })] },
  bass: { volume: 1, muted: false, pan: 0, fx: [preset('compressor', 1, { threshold: -14, ratio: 3 })] },
  drums: {
    volume: 1,
    muted: false,
    pan: 0,
    fx: [preset('compressor', 1, { threshold: -22, ratio: 4 }), preset('reverb', 2, { space: 'room', level: 0.12 })],
  },
  melody: {
    volume: 1,
    muted: false,
    pan: 0,
    fx: [preset('delay', 1, { mix: 0.2 }), preset('reverb', 2, { space: 'hall', level: 0.3 })],
  },
  drone: { volume: 0.8, muted: false, pan: 0, fx: [preset('reverb', 1, { space: 'hall', level: 0.35 })] },
})

export const DEFAULT_MIX: Mix = { master: 1, masterMuted: false, channels: fixedChannels() }

// Every piano roll track starts from these settings.
export const TRACK_CHANNEL: Channel = {
  volume: 1,
  muted: false,
  pan: 0,
  fx: [preset('reverb', 1, { space: 'hall', level: 0.25 })],
}

export const defaultChannel = (bus: Bus): Channel =>
  structuredClone(isTrackBus(bus) ? TRACK_CHANNEL : DEFAULT_MIX.channels[bus])

export const newMix = (): Mix => structuredClone(DEFAULT_MIX)
