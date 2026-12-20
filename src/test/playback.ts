import { vi } from 'vitest'
import type { AudioSink, PlaybackInputs, Timers } from '../audio/transport'
import type { BassNote } from '../theory/bass'
import { buildChord } from '../theory/chords'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { scaleOf } from './helpers'

export interface Played {
  name: 'chord' | 'bass' | 'melody' | 'drum' | 'drone'
  at: number
  args: unknown[]
}

export const clock = { ms: 0 }
export const played: Played[] = []

export const round = (x: number) => Math.round(x * 1e4) / 1e4

const record = (name: Played['name'], delayAt: number, args: unknown[]) => {
  played.push({ name, at: round(clock.ms / 1000 + (args[delayAt] as number)), args })
}

export const sink = {
  latency: 0.01,
  playChord: vi.fn<AudioSink['playChord']>((...args) => record('chord', 2, args)),
  playBass: vi.fn<AudioSink['playBass']>((...args) => record('bass', 2, args)),
  playMelody: vi.fn<AudioSink['playMelody']>((...args) => record('melody', 2, args)),
  playDrum: vi.fn<AudioSink['playDrum']>((...args) => record('drum', 2, args)),
  drone: vi.fn<AudioSink['drone']>((...args) => record('drone', 1, args)),
  stopAll: vi.fn<AudioSink['stopAll']>(),
  trackBus: (id: number) => `track-${id}` as const,
} satisfies AudioSink

export const timers: Timers = {
  setTimeout: (action, ms) => globalThis.setTimeout(action, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
  setInterval: (action, ms) => globalThis.setInterval(action, ms),
  clearInterval: (id) => globalThis.clearInterval(id),
}

export const resetPlayback = () => {
  clock.ms = 0
  played.length = 0
  vi.clearAllMocks()
}

// Steps fake timers by 25 ms so the transport tick runs at its real cadence. Needs vi.useFakeTimers().
export const advance = (seconds: number, wrap: (step: () => void) => void = (step) => step()) => {
  for (let i = 0; i < Math.round(seconds * 40); i++) {
    clock.ms += 25
    wrap(() => vi.advanceTimersByTime(25))
  }
}

export const scale = scaleOf('C', 'major-0')
export const chords = [buildChord(scale, 0), buildChord(scale, 3)]
export const CMAJ = [60, 64, 67]

export const bassNote = (beat: number, beats: number, midi: number, extra: Partial<BassNote> = {}): BassNote => ({
  midi,
  beat,
  beats,
  role: 'R',
  string: 0,
  fret: 0,
  velocity: 1,
  ...extra,
})

export const inputs = (overrides: Partial<PlaybackInputs> = {}): PlaybackInputs => ({
  chordRhythm: 'sustain',
  chords,
  bass: [[], []],
  bpm: 60,
  withBass: false,
  chordSound: 'keys',
  bassSound: 'finger',
  voicingFor: () => ({ midi: CMAJ }),
  loop: false,
  drumRows: patternRows(DRUM_PATTERNS.rock),
  drumKit: 'acoustic',
  withDrums: false,
  ...overrides,
})
