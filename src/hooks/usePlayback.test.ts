import { beforeEach, describe, expect, it, vi } from 'vitest'
import { playBass, playChord, playDrum } from '../audio'
import { buildChord } from '../theory/chords'
import { CHORD_RHYTHMS } from '../theory/comping'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import type { BassNote } from '../theory/bass'
import { scaleOf } from '../test/helpers'
import { scheduleBar, scheduleChord, scheduleDrums, type PlaybackInputs } from './usePlayback'

vi.mock('../audio', () => ({
  LATENCY: 0.01,
  audioTime: vi.fn(() => 0),
  stopAll: vi.fn(),
  playChord: vi.fn(),
  playBass: vi.fn(),
  playDrum: vi.fn(),
}))

const BAR = 4
const DELAY = 0.5
const scale = scaleOf('C', 'major-0')
const chords = [buildChord(scale, 0), buildChord(scale, 3)]
const CMAJ = [60, 64, 67]

const bassNote = (beat: number, beats: number, midi: number, extra: Partial<BassNote> = {}): BassNote => ({
  midi,
  beat,
  beats,
  role: 'R',
  string: 0,
  fret: 0,
  velocity: 1,
  ...extra,
})

const inputs = (overrides: Partial<PlaybackInputs> = {}): PlaybackInputs => ({
  chordRhythm: 'sustain',
  chords,
  bass: [[], []],
  bpm: 60,
  withBass: false,
  chordSound: 'keys',
  bassSound: 'finger',
  voicingFor: () => ({ midi: CMAJ, strum: false }),
  loop: false,
  drumRows: patternRows(DRUM_PATTERNS.rock),
  drumKit: 'acoustic',
  withDrums: false,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('scheduleBar chords', () => {
  it('plays a single sustained block over the whole bar', () => {
    scheduleBar(inputs(), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledTimes(1)
    expect(playChord).toHaveBeenCalledWith(CMAJ, false, 4 * (BAR / 4), DELAY, 'keys', 1, false)
  })

  it('falls back to sustain for an unknown rhythm', () => {
    scheduleBar(inputs({ chordRhythm: 'nope' }), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledTimes(1)
    expect(playChord).toHaveBeenCalledWith(CMAJ, false, 4, DELAY, 'keys', 1, false)
  })

  it('scales beat starts and durations with the bar length', () => {
    scheduleBar(inputs({ chordRhythm: 'halves' }), 0, DELAY, 2)
    expect(playChord).toHaveBeenCalledTimes(2)
    expect(playChord).toHaveBeenNthCalledWith(1, CMAJ, false, 1, DELAY, 'keys', 1, false)
    expect(playChord).toHaveBeenNthCalledWith(2, CMAJ, false, 1, DELAY + 1, 'keys', 0.85, false)
  })

  it('passes the chosen chord sound and the voicing of the requested bar', () => {
    const voicingFor = vi.fn((i: number) => ({ midi: i === 1 ? [53, 57, 60] : CMAJ, strum: false }))
    scheduleBar(inputs({ voicingFor, chordSound: 'pad' }), 1, DELAY, BAR)
    expect(voicingFor).toHaveBeenCalledWith(1)
    expect(playChord).toHaveBeenCalledWith([53, 57, 60], false, 4, DELAY, 'pad', 1, false)
  })

  it('strums every hit of a strum rhythm and flags only up strokes', () => {
    scheduleBar(inputs({ chordRhythm: 'strum' }), 0, DELAY, BAR)
    const { hits } = CHORD_RHYTHMS.strum
    expect(playChord).toHaveBeenCalledTimes(6)
    hits.forEach((h, k) => {
      expect(playChord).toHaveBeenNthCalledWith(
        k + 1,
        CMAJ,
        true,
        h.beats,
        DELAY + h.beat,
        'keys',
        h.velocity,
        h.kind === 'up',
      )
    })
    expect(vi.mocked(playChord).mock.calls.map((c) => c[6])).toEqual([false, false, true, true, false, true])
  })

  it('strums block hits when the voicing asks for it', () => {
    scheduleBar(inputs({ voicingFor: () => ({ midi: CMAJ, strum: true }) }), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledWith(CMAJ, true, 4, DELAY, 'keys', 1, false)
  })

  it('plays one sorted note per arpeggio hit, cycling upwards', () => {
    scheduleBar(
      inputs({ chordRhythm: 'arpUp', voicingFor: () => ({ midi: [67, 60, 64], strum: false }) }),
      0,
      DELAY,
      BAR,
    )
    expect(playChord).toHaveBeenCalledTimes(8)
    const calls = vi.mocked(playChord).mock.calls
    expect(calls.map((c) => c[0])).toEqual([[60], [64], [67], [60], [64], [67], [60], [64]])
    calls.forEach((c, k) => {
      expect(c.slice(1)).toEqual([false, 0.5, DELAY + k / 2, 'keys', 0.8, false])
    })
  })

  it('goes back down in upDown arpeggios', () => {
    scheduleBar(inputs({ chordRhythm: 'arpUpDown' }), 0, DELAY, BAR)
    expect(vi.mocked(playChord).mock.calls.map((c) => c[0][0])).toEqual([60, 64, 67, 64, 60, 64, 67, 64])
  })
})

describe('scheduleBar bass', () => {
  const bass: BassNote[][] = [
    [bassNote(0, 1, 36)],
    [
      bassNote(0, 1, 40, { hold: 1.5, velocity: 0.9 }),
      bassNote(1, 1, 40, { tied: true }),
      bassNote(2, 2, 43, { velocity: 0.8 }),
    ],
  ]

  it('skips bass when withBass is false', () => {
    scheduleBar(inputs({ bass, withBass: false }), 1, DELAY, BAR)
    expect(playBass).not.toHaveBeenCalled()
  })

  it('skips tied notes and uses hold, falling back to beats, at 95% length', () => {
    scheduleBar(inputs({ bass, withBass: true, bassSound: 'synth' }), 1, DELAY, BAR)
    expect(playBass).toHaveBeenCalledTimes(2)
    expect(playBass).toHaveBeenNthCalledWith(1, 40, 1.5 * 0.95, DELAY, 'synth', 0.9)
    expect(playBass).toHaveBeenNthCalledWith(2, 43, 2 * 0.95, DELAY + 2, 'synth', 0.8)
  })

  it('scales bass timing with the bar length', () => {
    scheduleBar(inputs({ bass, withBass: true }), 1, DELAY, 2)
    expect(playBass).toHaveBeenNthCalledWith(1, 40, 1.5 * 0.5 * 0.95, DELAY, 'finger', 0.9)
    expect(playBass).toHaveBeenNthCalledWith(2, 43, 2 * 0.5 * 0.95, DELAY + 1, 'finger', 0.8)
  })

  it('plays nothing when the bar has no bass entry', () => {
    scheduleBar(inputs({ bass: [], withBass: true }), 0, DELAY, BAR)
    expect(playBass).not.toHaveBeenCalled()
  })
})

describe('scheduleBar drums', () => {
  it('skips drums when withDrums is false', () => {
    scheduleBar(inputs({ withDrums: false }), 0, DELAY, BAR)
    expect(playDrum).not.toHaveBeenCalled()
  })

  it('schedules every non-empty step of a 16 step pattern', () => {
    scheduleBar(inputs({ withDrums: true, drumKit: 'electro' }), 0, DELAY, BAR)
    const calls = vi.mocked(playDrum).mock.calls
    expect(calls).toHaveLength(13)
    const of = (voice: string) => calls.filter((c) => c[0] === voice)
    expect(of('kick').map((c) => c[2])).toEqual([0, 8, 10].map((k) => DELAY + k / 4))
    expect(of('snare').map((c) => c[2])).toEqual([4, 12].map((k) => DELAY + k / 4))
    expect(of('closedHat')).toHaveLength(8)
    expect(calls.every((c) => c[1] === 'electro')).toBe(true)
  })

  it('maps hit levels to velocities', () => {
    scheduleBar(inputs({ withDrums: true }), 0, DELAY, BAR)
    const hats = vi.mocked(playDrum).mock.calls.filter((c) => c[0] === 'closedHat')
    expect(hats.map((c) => c[3])).toEqual([1, 0.7, 1, 0.7, 1, 0.7, 1, 0.7])
    expect(vi.mocked(playDrum).mock.calls.find((c) => c[0] === 'kick')?.[3]).toBe(1)
  })

  it('plays ghost notes softly', () => {
    scheduleBar(inputs({ withDrums: true, drumRows: patternRows(DRUM_PATTERNS.funk) }), 0, DELAY, BAR)
    expect(playDrum).toHaveBeenCalledWith('snare', 'acoustic', DELAY + 7 / 4, 0.35)
    expect(playDrum).toHaveBeenCalledWith('snare', 'acoustic', DELAY + 4 / 4, 1)
  })

  it('derives step timing from the pattern length', () => {
    scheduleBar(inputs({ withDrums: true, drumRows: patternRows(DRUM_PATTERNS.shuffle) }), 0, DELAY, BAR)
    const kicks = vi.mocked(playDrum).mock.calls.filter((c) => c[0] === 'kick')
    expect(kicks.map((c) => c[2])).toEqual([DELAY, DELAY + 2])
  })
})

describe('shortened chords', () => {
  it('cuts bass notes and holds at the end of a two-beat chord', () => {
    const bass = [[bassNote(0, 1, 36, { hold: 4 }), bassNote(1, 3, 43), bassNote(3, 1, 40)], []]
    scheduleChord(inputs({ withBass: true, bass }), 0, 0, 1, 2)
    const calls = vi.mocked(playBass).mock.calls.map(([midi, duration, delay]) => [midi, duration, delay])
    expect(calls).toEqual([
      [36, 2 * 0.95, 0],
      [43, 1 * 0.95, 1],
    ])
  })

  it('stops drum hits at the end of the progression', () => {
    scheduleDrums(inputs({ withDrums: true }), 0, 4, 3)
    const times = vi.mocked(playDrum).mock.calls.map(([, , delay]) => delay ?? 0)
    expect(times.length).toBeGreaterThan(0)
    expect(Math.max(...times)).toBeLessThan(3)
  })
})
