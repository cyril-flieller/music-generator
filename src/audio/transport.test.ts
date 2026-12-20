import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RHYTHMS, bassLine, type BassNote } from '../theory/bass'
import { CHORD_RHYTHMS, CHANGE_PATTERNS, chordSpans } from '../theory/comping'
import { DRUM_PATTERNS, DRUM_VOICES, patternRows, type DrumVoice, type Hit } from '../theory/drums'
import {
  CMAJ,
  advance,
  bassNote,
  chords,
  clock,
  inputs,
  played,
  resetPlayback,
  round,
  scale,
  sink,
  timers,
} from '../test/playback'
import { IMPROV_RHYTHMS } from '../theory/improvLine'
import type { MelodyNote, NextNote } from '../theory/melody'
import {
  chordTie,
  createTransport,
  scheduleChord,
  scheduleDrums,
  type MelodyTrack,
  type PlaybackInputs,
  type Segment,
} from './transport'

const { playChord, playBass, playDrum } = sink

const BAR = 4
const DELAY = 0.5

const scheduleBar = (i: PlaybackInputs, index: number, delay: number, bar: number) => {
  scheduleChord(sink, i, index, delay, bar / 4)
  scheduleDrums(sink, i, delay, bar)
}

beforeEach(resetPlayback)

describe('scheduleBar chords', () => {
  it('plays a single sustained block over the whole bar', () => {
    scheduleBar(inputs(), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledTimes(1)
    expect(playChord).toHaveBeenCalledWith(CMAJ, 4 * (BAR / 4), DELAY, 'keys', 1, undefined)
  })

  it('falls back to sustain for an unknown rhythm', () => {
    scheduleBar(inputs({ chordRhythm: 'nope' }), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledTimes(1)
    expect(playChord).toHaveBeenCalledWith(CMAJ, 4, DELAY, 'keys', 1, undefined)
  })

  it('scales beat starts and durations with the bar length', () => {
    scheduleBar(inputs({ chordRhythm: 'halves' }), 0, DELAY, 2)
    expect(playChord).toHaveBeenCalledTimes(2)
    expect(playChord).toHaveBeenNthCalledWith(1, CMAJ, 1, DELAY, 'keys', 1, undefined)
    expect(playChord).toHaveBeenNthCalledWith(2, CMAJ, 1, DELAY + 1, 'keys', 0.85, undefined)
  })

  it('multiplies the level of the chord into the velocity of its hits', () => {
    scheduleBar(inputs({ chordRhythm: 'halves', chordLevels: [0.5] }), 0, DELAY, 2)
    expect(playChord).toHaveBeenNthCalledWith(1, CMAJ, 1, DELAY, 'keys', 0.5, undefined)
    expect(playChord).toHaveBeenNthCalledWith(2, CMAJ, 1, DELAY + 1, 'keys', 0.425, undefined)
  })

  it('plays a chord without a level exactly as before', () => {
    scheduleBar(inputs({ chordLevels: [undefined] }), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledWith(CMAJ, 4 * (BAR / 4), DELAY, 'keys', 1, undefined)
  })

  it('passes the chosen chord sound and the voicing of the requested bar', () => {
    const voicingFor = vi.fn((i: number) => ({ midi: i === 1 ? [53, 57, 60] : CMAJ }))
    scheduleBar(inputs({ voicingFor, chordSound: 'pad' }), 1, DELAY, BAR)
    expect(voicingFor).toHaveBeenCalledWith(1)
    expect(playChord).toHaveBeenCalledWith([53, 57, 60], 4, DELAY, 'pad', 1, undefined)
  })

  it('passes the stroke of every hit of a strum rhythm and none for a block', () => {
    scheduleBar(inputs({ chordRhythm: 'strum' }), 0, DELAY, BAR)
    const { hits } = CHORD_RHYTHMS.strum
    expect(playChord).toHaveBeenCalledTimes(6)
    hits.forEach((h, k) => {
      expect(playChord).toHaveBeenNthCalledWith(k + 1, CMAJ, h.beats, DELAY + h.beat, 'keys', h.velocity, h.kind)
    })
    expect(vi.mocked(playChord).mock.calls.map((c) => c[5])).toEqual(['down', 'down', 'up', 'up', 'down', 'up'])
  })

  it('plays one sorted note per arpeggio hit, cycling upwards', () => {
    scheduleBar(inputs({ chordRhythm: 'arpUp', voicingFor: () => ({ midi: [67, 60, 64] }) }), 0, DELAY, BAR)
    expect(playChord).toHaveBeenCalledTimes(8)
    const calls = vi.mocked(playChord).mock.calls
    expect(calls.map((c) => c[0])).toEqual([[60], [64], [67], [60], [64], [67], [60], [64]])
    calls.forEach((c, k) => {
      expect(c.slice(1)).toEqual([0.5, DELAY + k / 2, 'keys', 0.8, undefined])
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
    scheduleChord(sink, inputs({ withBass: true, bass }), 0, 0, 1, 2)
    const calls = vi.mocked(playBass).mock.calls.map(([midi, duration, delay]) => [midi, duration, delay])
    expect(calls).toEqual([
      [36, 2 * 0.95, 0],
      [43, 1 * 0.95, 1],
    ])
  })

  it('stops drum hits at the end of the progression', () => {
    scheduleDrums(sink, inputs({ withDrums: true }), 0, 4, 3)
    const times = vi.mocked(playDrum).mock.calls.map(([, , delay]) => delay ?? 0)
    expect(times.length).toBeGreaterThan(0)
    expect(Math.max(...times)).toBeLessThan(3)
  })
})

describe('tied chords', () => {
  const C = [60, 64, 67]
  const F = [60, 65, 69]
  const spans = chordSpans(3, CHANGE_PATTERNS.bar)
  const three = (over: Partial<PlaybackInputs> = {}, voicings: number[][] = [C, F, C]) =>
    inputs({
      chords: [...chords, ...chords.slice(0, 1)],
      bass: [[], [], []],
      voicingFor: (i) => ({ midi: voicings[i] }),
      ...over,
    })
  const chordAt = (i: PlaybackInputs, index: number) => {
    vi.mocked(playChord).mockClear()
    scheduleChord(sink, i, index, 0, 1, 4, index * 4, undefined, undefined, {
      held: index > 0 ? chordTie(i, index - 1, spans) : undefined,
      out: chordTie(i, index, spans),
    })
    return vi.mocked(playChord).mock.calls.map(([midis, duration, delay]) => [midis, duration, delay])
  }

  it('keeps the shared notes ringing through the first hit of the next chord and strikes the others as usual', () => {
    const i = three({ chordTies: [true, false, false] })
    expect(chordAt(i, 0)).toEqual([
      [[64, 67], 4, 0],
      [[60], 8, 0],
    ])
    expect(chordAt(i, 1)).toEqual([[[65, 69], 4, 0]])
  })

  it('plays two identical chords tied as one held chord', () => {
    const i = three({ chordTies: [true, false, false] }, [C, C, C])
    expect(chordAt(i, 0)).toEqual([[C, 8, 0]])
    expect(chordAt(i, 1)).toEqual([])
  })

  it('carries a hold through a run of tied chords, striking once', () => {
    const i = three({ chordTies: [true, true, false] }, [C, C, C])
    expect(chordAt(i, 0)).toEqual([[C, 12, 0]])
    expect(chordAt(i, 1)).toEqual([])
    expect(chordAt(i, 2)).toEqual([])
  })

  it('strikes the next chord in full when no note is shared', () => {
    const i = three({ chordTies: [true, false, false] }, [C, [62, 65, 71], C])
    expect(chordAt(i, 0)).toEqual([[C, 4, 0]])
    expect(chordAt(i, 1)).toEqual([[[62, 65, 71], 4, 0]])
  })

  it('plays an untied chord exactly as before', () => {
    const tied = three({ chordTies: [false, undefined, false] })
    const plain = three()
    expect(chordAt(tied, 0)).toEqual(chordAt(plain, 0))
    expect(chordAt(tied, 1)).toEqual(chordAt(plain, 1))
    expect(chordAt(plain, 0)).toEqual([[C, 4, 0]])
  })

  it('cannot tie the last chord out', () => {
    const i = three({ chordTies: [false, false, true] })
    expect(chordTie(i, 2, spans)).toEqual([])
    expect(chordAt(i, 2)).toEqual([[C, 4, 0]])
  })

  it('extends only the last hit of a chord and spares the first hit of the next one', () => {
    const i = three({ chordTies: [true, false, false], chordRhythm: 'halves' }, [C, F, C])
    const first = chordAt(i, 0)
    expect(first[0]).toEqual([C, 2, 0])
    expect(first.slice(1)).toEqual([
      [[64, 67], 2, 2],
      [[60], 4, 2],
    ])
    expect(chordAt(i, 1)).toEqual([
      [[65, 69], 2, 0],
      [F, 2, 2],
    ])
  })

  it('holds a shared arpeggio note over the change and does not strike it again', () => {
    const next = [64, 67, 72]
    const i = three({ chordTies: [true, false, false], chordRhythm: 'arpUp' }, [C, next, C])
    const calls = chordAt(i, 0)
    expect(calls).toHaveLength(8)
    expect(calls[7]).toEqual([[64], 1, 3.5])
    expect(chordAt(i, 1)[0]).toEqual([[67], 0.5, 0.5])
    expect(chordTie(three({ chordTies: [true, false, false], chordRhythm: 'arpUp' }, [C, F, C]), 0, spans)).toEqual([])
  })

  it('plays nothing for the first hit of the next chord when it only holds shared notes, whatever the rhythm', () => {
    const i = three({ chordTies: [true, false, false], chordRhythm: 'quarters' }, [C, C, C])
    const next = chordAt(i, 1)
    expect(next.every(([, , delay]) => (delay as number) > 0)).toBe(true)
    expect(next).toHaveLength(3)
  })
})

describe('transport', () => {
  const start = (overrides: Partial<PlaybackInputs> = {}) => {
    const live = { current: inputs({ bpm: 120, ...overrides }) }
    const playing: (number | null)[] = []
    const transport = createTransport({
      live,
      now: () => clock.ms / 1000,
      timers,
      sink,
      onPlaying: (i) => playing.push(i),
      onBarStart: () => {},
    })
    return { live, transport, playing }
  }
  const only = (name: string) => played.filter((e) => e.name === name)

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('holds the shared notes of a tied chord across the change when it plays', () => {
    const { transport } = start({
      chordTies: [true, false],
      voicingFor: (i) => ({ midi: i === 0 ? [60, 64, 67] : [60, 65, 69] }),
    })
    transport.play()
    advance(5)
    expect(only('chord').map((e) => [e.args[0], e.args[1], round(e.at - 0.08)])).toEqual([
      [[64, 67], 4 * 0.5, 0],
      [[60], 8 * 0.5, 0],
      [[65, 69], 4 * 0.5, 2],
    ])
  })

  it('strikes every note of a tied chord when the run starts on the chord it is tied into', () => {
    const { transport } = start({
      chordTies: [true, false],
      voicingFor: (i) => ({ midi: i === 0 ? [60, 64, 67] : [60, 65, 69] }),
    })
    transport.play({ startAt: 4 })
    advance(3)
    expect(only('chord').map((e) => e.args[0])).toEqual([[60, 65, 69]])
  })

  it('keeps its pending timer set bounded across many loops', () => {
    const { transport } = start({ loop: true, withDrums: true })
    transport.play()
    advance(120)
    expect(transport.pendingTimers()).toBeLessThan(20)
  })

  describe('in 6/8', () => {
    it('schedules drums, bass, chords and a melody track on the eighths of their bars', () => {
      const bar = 1.5
      const eighth = 0.25
      const track: MelodyTrack = {
        kind: 'pianoRoll',
        id: 3,
        name: 'Roll',
        notes: [
          { midi: 72, step: 0, length: 2 },
          { midi: 74, step: 6, length: 2 },
          { midi: 76, step: 10, length: 2 },
          { midi: 77, step: 12, length: 6 },
        ],
        sound: 'lead',
        on: true,
        transpose: 0,
      }
      const drumRows = patternRows(DRUM_PATTERNS.sixEight, '6/8')
      const { transport } = start({
        meter: '6/8',
        chordRhythm: 'strum68',
        withBass: true,
        bass: bassLine(chords, 'root-fifth', scale, undefined, RHYTHMS.bass68Rock, {
          jazz: false,
          fill: false,
          meter: '6/8',
        }),
        withDrums: true,
        drumRows,
        melodies: [track],
      })
      transport.play()
      advance(4)
      const rel = (e: { at: number }) => round(e.at - 0.08)

      expect(only('chord').map(rel)).toEqual(
        [0, 1, 2, 3, 4, 5].flatMap((k) => [k * eighth, (k + 6) * eighth]).sort((a, b) => a - b),
      )
      expect(only('chord').map((e) => e.args[5])).toEqual(
        Array(2).fill(['down', 'down', 'up', 'down', 'down', 'up']).flat(),
      )
      expect(only('bass').map(rel)).toEqual([0, 0.5, 0.75, 1.25, 1.5, 2, 2.25, 2.75])
      expect(only('melody').map(rel)).toEqual([0, 0.75, 1.25, 1.5])
      const hits = DRUM_VOICES.reduce((n, v) => n + drumRows[v].filter((h) => h !== '.').length, 0)
      expect(only('drum')).toHaveLength(hits * 2)
      const snares = only('drum')
        .filter((e) => e.args[0] === 'snare')
        .map(rel)
      expect(snares).toEqual([0.75, 2.25])
      for (const e of only('drum')) {
        expect(rel(e)).toBeLessThan(2 * bar)
        expect(round((rel(e) % bar) / (bar / 12))).toBe(Math.round((rel(e) % bar) / (bar / 12)))
      }
    })
  })

  describe('in 3/4', () => {
    const kickOnly = () => {
      const quiet = () => Array.from({ length: 4 }, () => '.' as const)
      const rows = Object.fromEntries(DRUM_VOICES.map((v) => [v, quiet()])) as Record<DrumVoice, Hit[]>
      rows.kick[0] = 'x'
      return rows
    }
    const kicks = () =>
      only('drum')
        .filter((e) => e.args[0] === 'kick')
        .map((e) => e.at)

    it('starts a drum bar every 3 beats', () => {
      const { transport } = start({ loop: true, withDrums: true, meter: '3/4', drumRows: kickOnly() })
      transport.play()
      advance(4.6)
      // 120 bpm: a bar lasts 1.5 s.
      expect(kicks()).toEqual([0.08, 1.58, 3.08, 4.58])
    })

    it('schedules drums, bass, chords and a melody track inside their bars', () => {
      const bar = 1.5
      const track: MelodyTrack = {
        kind: 'pianoRoll',
        id: 3,
        name: 'Roll',
        notes: [
          { midi: 72, step: 0, length: 4 },
          { midi: 74, step: 8, length: 4 },
          { midi: 76, step: 12, length: 12 },
        ],
        sound: 'lead',
        on: true,
        transpose: 0,
      }
      const drumRows = patternRows(DRUM_PATTERNS.waltz, '3/4')
      const { transport } = start({
        meter: '3/4',
        chordRhythm: 'waltz34',
        withBass: true,
        bass: bassLine(chords, 'root-fifth', scale, undefined, RHYTHMS.waltzQuarters, {
          jazz: false,
          fill: false,
          meter: '3/4',
        }),
        withDrums: true,
        drumRows,
        melodies: [track],
      })
      transport.play()
      advance(4)
      const rel = (e: { at: number }) => round(e.at - 0.08)
      const inBar = (e: { at: number }) => round(rel(e) % bar)
      const beats = (name: string) => only(name).map((e) => inBar(e) / 0.5)

      expect(beats('chord')).toEqual([0, 1, 2, 0, 1, 2])
      expect(beats('bass')).toEqual([0, 1, 2, 0, 1, 2])
      expect(only('chord').map(rel)).toEqual([0, 0.5, 1, 1.5, 2, 2.5])
      expect(only('melody').map(rel)).toEqual([0, 1, 1.5])
      const hits = DRUM_VOICES.reduce((n, v) => n + drumRows[v].filter((h) => h !== '.').length, 0)
      expect(only('drum')).toHaveLength(hits * 2)
      for (const e of only('drum')) {
        expect(rel(e)).toBeGreaterThanOrEqual(0)
        expect(rel(e)).toBeLessThan(2 * bar)
        expect(round(inBar(e) / (bar / 12))).toBe(Math.round(inBar(e) / (bar / 12)))
      }
    })

    it('skips the improv onsets that fall past a 3 beat bar', () => {
      const onImprovNote = vi.fn()
      const layer = {
        sound: 'lead',
        rhythm: IMPROV_RHYTHMS.quarters,
        next: vi.fn<NextNote>((_chord, step) => ({ note: { midi: 60 + step }, dir: 1 })),
      }
      const { transport } = start({ meter: '3/4', improvOn: true, improvLayer: { current: layer }, onImprovNote })
      transport.play()
      advance(3.4)
      const beats = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.beat] : []))
      beats.slice(0, 6).forEach((beat, k) => expect(beat).toBeCloseTo(k, 6))
      expect(onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.beats] : [])).slice(0, 6)).toEqual([1, 1, 1, 1, 1, 1])
    })

    it('keeps the bars of the drums in place when the run starts part of the way through a bar', () => {
      const { transport } = start({ loop: true, withDrums: true, meter: '6/8', changes: 'half', drumRows: kickOnly() })
      transport.play({ startAt: 1.5 })
      advance(1)
      // The second chord starts 1.5 beats into its bar, so the next bar line is 1.5 beats in.
      expect(kicks()).toEqual([0.83])
    })
  })

  describe('after the tab froze', () => {
    const freeze = (seconds: number) => {
      clock.ms += seconds * 1000
      vi.advanceTimersByTime(25)
    }
    const bass = [[bassNote(0, 4, 36)], [bassNote(0, 4, 38)]]
    const improvLayer = {
      current: {
        sound: 'lead',
        rhythm: IMPROV_RHYTHMS.eighths,
        next: vi.fn<NextNote>((_chord, step) => ({ note: { midi: 60 + step }, dir: 1 })),
      },
    }
    const onGrid = (at: number, origin: number, step: number) => {
      const k = (at - origin) / step
      return Math.abs(k - Math.round(k)) < 1e-3
    }

    const run = () => {
      const onImprovNote = vi.fn()
      const t = start({ loop: true, withDrums: true, withBass: true, bass, improvOn: true, improvLayer, onImprovNote })
      t.transport.play()
      advance(1)
      return { ...t, onImprovNote, before: played.length }
    }

    it('skips the notes it missed and only schedules the upcoming window', () => {
      const { before } = run()
      freeze(600)
      const now = clock.ms / 1000
      const after = played.slice(before)
      expect(after.length).toBeGreaterThan(0)
      after.forEach((e) => {
        expect(e.at, e.name).toBeGreaterThanOrEqual(now - 0.05)
        expect(e.at, e.name).toBeLessThan(now + 2.31)
      })
      const chordsAfter = after.filter((e) => e.name === 'chord')
      chordsAfter.forEach((e) => expect(onGrid(e.at, 0.08, 2)).toBe(true))
      expect(after.filter((e) => e.name === 'drum').every((e) => onGrid(e.at, 0.08, 0.125))).toBe(true)
      expect(after.filter((e) => e.name === 'melody').every((e) => onGrid(e.at, 0.08, 0.25))).toBe(true)
    })

    it('keeps the position, the loop and the improv line moving', () => {
      const { transport, onImprovNote, before } = run()
      const loopBefore = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.loop] : [])).at(-1)
      freeze(600)
      advance(0.5)
      const beats = (clock.ms / 1000 - 0.01 - 0.08) / 0.5
      expect(transport.position()).toBeCloseTo(beats % 8, 6)
      expect(transport.pendingTimers()).toBeLessThan(40)
      const loops = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.loop] : []))
      expect(loops.at(-1)).toBeGreaterThan(loopBefore + 10)
      expect(played.length - before).toBeLessThan(60)
    })

    it('does not signal bass or improv notes that were missed', () => {
      const { onImprovNote } = run()
      const signalled = onImprovNote.mock.calls.length
      freeze(600)
      advance(0.4)
      expect(onImprovNote.mock.calls.length - signalled).toBeLessThanOrEqual(2 * 4)
    })

    it('plays a note that is only a little late', () => {
      const { before } = run()
      freeze(0.35)
      expect(played.slice(before).length).toBeGreaterThan(0)
    })
  })

  describe('end of a non-loop run', () => {
    it('keeps reporting the playhead while the final bar is still audible', () => {
      const { transport } = start()
      transport.play()
      advance(3)
      expect(transport.position()).toBeCloseTo((3 - 0.01 - 2.08) / 0.5 + 4, 6)
      advance(1.2)
      expect(transport.position()).toBeNull()
    })

    it('reports not running as soon as the last bar is queued, so play restarts', () => {
      const { transport } = start()
      transport.play()
      advance(1.7)
      expect(transport.running()).toBe(true)
      advance(0.2)
      expect(transport.running()).toBe(false)
    })

    it('plays the drums of the final bar when an improv layer keeps the transport going', () => {
      const next = vi.fn<NextNote>(() => null)
      const { transport } = start({
        withDrums: true,
        improvOn: true,
        improvLayer: { current: { sound: 'lead', rhythm: IMPROV_RHYTHMS.quarters, next } },
      })
      transport.play()
      advance(5)
      const kicks = played.filter((e) => e.name === 'drum' && e.args[0] === 'kick').map((e) => e.at)
      expect(kicks).toEqual([0.08, 1.08, 1.33, 2.08, 3.08, 3.33])
    })
  })

  describe('anticipation bass', () => {
    const pushed = bassNote(3.5, 0.5, 41, { hold: 2 })
    const tiedDownbeat = bassNote(0, 1.5, 41, { tied: true })
    const bass = [
      [bassNote(0, 1.5, 36), pushed],
      [tiedDownbeat, bassNote(1.5, 1, 45)],
    ]

    it('lets the pushed note ring over the bar line and skips the tied downbeat', () => {
      const { transport } = start({ withBass: true, bass })
      transport.play()
      advance(2.5)
      expect(only('bass').map((e) => [e.at, e.args[0], round(e.args[1] as number)])).toEqual([
        [0.08, 36, round(1.5 * 0.5 * 0.95)],
        [1.83, 41, round(2 * 0.5 * 0.95)],
        [2.83, 45, round(1 * 0.5 * 0.95)],
      ])
    })

    it('strikes the tied note when the push was cut off by a short chord', () => {
      const { transport } = start({ withBass: true, bass, changes: 'half' })
      transport.play()
      advance(1.5)
      expect(only('bass').map((e) => [e.at, e.args[0]])).toEqual([
        [0.08, 36],
        [1.08, 41],
        [1.83, 45],
      ])
    })

    it('does not change a progression without tied notes', () => {
      const plain = [[bassNote(0, 1.5, 36), pushed], [bassNote(0, 1.5, 41)]]
      const { transport } = start({ withBass: true, bass: plain })
      transport.play()
      advance(2.5)
      const pushedCall = only('bass').find((e) => e.at === 1.83)
      expect(pushedCall?.args[1]).toBeCloseTo(0.5 * 0.5 * 0.95, 6)
      expect(only('bass').some((e) => e.at === 2.08)).toBe(true)
    })
  })

  describe('bass notes heard', () => {
    it('signals every bass note with its pass, start and length, at the moment it sounds', () => {
      const onBassNote = vi.fn()
      const bass = [[bassNote(0, 1.5, 36), bassNote(1.5, 1, 38)], [bassNote(0, 2, 41)]]
      const { transport } = start({ withBass: true, bass, onBassNote })
      transport.play()
      advance(0.1)
      expect(onBassNote.mock.calls.map(([n]) => n)).toEqual([
        { midi: 36, loop: expect.any(Number), beat: 0, beats: 1.5, room: 1.5 },
      ])
      advance(2.1)
      const heard = onBassNote.mock.calls.map(([n]) => [n.midi, n.beat, n.beats])
      expect(heard).toEqual([
        [36, 0, 1.5],
        [38, 1.5, 1],
        [41, 4, 2],
      ])
      expect(new Set(onBassNote.mock.calls.map(([n]) => n.loop)).size).toBe(1)
    })

    it('gives every note the room up to the next one, or to the end of its chord, whatever its own length', () => {
      const onBassNote = vi.fn()
      const bass = [[bassNote(0, 0.5, 36), bassNote(2, 0.25, 38), bassNote(3, 0.5, 40)], []]
      const { transport } = start({ withBass: true, bass, onBassNote })
      transport.play()
      advance(4)
      expect(onBassNote.mock.calls.map(([n]) => [n.beat, n.beats, n.room])).toEqual([
        [0, 0.5, 2],
        [2, 0.25, 1],
        [3, 0.5, 1],
      ])
    })

    it('says how a note is played when it is a ghost or an approach note', () => {
      const onBassNote = vi.fn()
      const bass = [
        [bassNote(0, 1, 36), bassNote(1, 0.5, 36, { role: 'ghost' }), bassNote(3, 1, 35, { role: 'approach' })],
        [],
      ]
      const { transport } = start({ withBass: true, bass, onBassNote })
      transport.play()
      advance(4)
      expect(onBassNote.mock.calls.map(([n]) => n.articulation)).toEqual([undefined, 'ghost', 'approach'])
    })

    it('does not signal a note that continues a tied one, nor anything without bass', () => {
      const onBassNote = vi.fn()
      const { transport } = start({ withBass: false, bass: [[bassNote(0, 1, 36)], []], onBassNote })
      transport.play()
      advance(3)
      expect(onBassNote).not.toHaveBeenCalled()
    })
  })

  describe('improv layer', () => {
    const layer = () => ({
      sound: 'lead',
      rhythm: IMPROV_RHYTHMS.quarters,
      next: vi.fn<NextNote>((_chord, step) => ({ note: { midi: 60 + step }, dir: 1 })),
    })

    it('does not refill the improv signal after improv is switched off', () => {
      const onImprovNote = vi.fn()
      const { live, transport } = start({ improvOn: true, improvLayer: { current: layer() }, onImprovNote })
      transport.play()
      expect(onImprovNote).toHaveBeenCalledTimes(1)
      live.current = { ...live.current, improvOn: false }
      onImprovNote.mockClear()
      advance(1)
      expect(onImprovNote).not.toHaveBeenCalled()
    })

    it('reports where each note starts, even when the timers run late', () => {
      const onImprovNote = vi.fn()
      const eighths = { ...layer(), rhythm: IMPROV_RHYTHMS.eighths }
      const { transport } = start({ improvOn: true, improvLayer: { current: eighths }, onImprovNote })
      transport.play()
      advance(0.3)
      advance(0.4)
      advance(4.5)
      const beats = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.beat] : []))
      expect(beats.length).toBeGreaterThan(8)
      beats.forEach((beat, k) => expect(beat).toBeCloseTo((k * 0.5) % 8, 6))
    })

    it('reports the pass, the start and the length of every note of an uneven rhythm', () => {
      const onImprovNote = vi.fn()
      const tresillo = { ...layer(), rhythm: IMPROV_RHYTHMS.tresillo }
      const { transport } = start({ improvOn: true, improvLayer: { current: tresillo }, onImprovNote })
      transport.play()
      advance(6)
      const notes = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n] : []))
      expect(notes.slice(0, 6).map((n) => [n.beat, n.beats])).toEqual([
        [0, 1.5],
        [1.5, 1.5],
        [3, 1],
        [4, 1.5],
        [5.5, 1.5],
        [7, 1],
      ])
      expect(new Set(notes.slice(0, 6).map((n) => n.loop)).size).toBe(1)
    })

    it('starts a new pass at every wrap of the progression, with the beats starting over', () => {
      const onImprovNote = vi.fn()
      const { transport } = start({ improvOn: true, improvLayer: { current: layer() }, onImprovNote })
      transport.play()
      advance(17)
      const notes = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n] : []))
      const first = notes[0].loop
      expect(notes.map((n) => [n.loop - first, n.beat]).slice(6, 10)).toEqual([
        [0, 6],
        [0, 7],
        [1, 0],
        [1, 1],
      ])
    })

    it('gives a restarted run a pass of its own', () => {
      const onImprovNote = vi.fn()
      const { transport } = start({ improvOn: true, improvLayer: { current: layer() }, onImprovNote })
      transport.play()
      advance(1.5)
      const before = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.loop] : []))
      transport.play()
      advance(1.5)
      const all = onImprovNote.mock.calls.flatMap(([n]) => (n ? [n.loop] : []))
      expect(Math.max(...before)).toBeLessThan(all.at(-1))
    })

    it('still reports notes while improv stays on', () => {
      const onImprovNote = vi.fn()
      const { transport } = start({ improvOn: true, improvLayer: { current: layer() }, onImprovNote })
      transport.play()
      advance(1.2)
      expect(onImprovNote.mock.calls.map(([n]) => n?.midi)).toEqual([undefined, 60, 61, 62])
    })
  })

  describe('piano roll tracks', () => {
    const track = (notes: MelodyNote[]): MelodyTrack => ({
      kind: 'pianoRoll',
      id: 3,
      name: 'Roll',
      notes,
      sound: 'lead',
      on: true,
      transpose: 0,
    })
    const melody = () => only('melody').map((e) => [e.at, e.args[0], round(e.args[1] as number)])

    it('plays a note that spans a chord change once, at its full length', () => {
      const { transport } = start({ melodies: [track([{ midi: 72, step: 12, length: 12 }])] })
      transport.play()
      advance(4)
      expect(melody()).toEqual([[round(0.08 + 3 * 0.5), 72, round(3 * 0.5 * 0.95)]])
    })

    it('caps a note that crosses the end of the progression at that end', () => {
      const { transport } = start({ melodies: [track([{ midi: 72, step: 28, length: 12 }])] })
      transport.play()
      advance(5)
      expect(melody()).toEqual([[round(0.08 + 7 * 0.5), 72, round(1 * 0.5 * 0.95)]])
    })

    it('plays a note without expression at full level with the usual gate', () => {
      const { transport } = start({ melodies: [track([{ midi: 72, step: 0, length: 4 }])] })
      transport.play()
      advance(2)
      const [event] = only('melody')
      expect(event.args[1]).toBeCloseTo(0.5 * 0.95)
      expect(event.args[4]).toBe(1)
    })

    it('scales the level of a note by its velocity', () => {
      const { transport } = start({
        melodies: [
          track([
            { midi: 72, step: 0, length: 4, velocity: 0.4 },
            { midi: 74, step: 4, length: 4 },
          ]),
        ],
      })
      transport.play()
      advance(3)
      expect(only('melody').map((e) => e.args[4])).toEqual([0.4, 1])
    })

    it('holds a legato note to its full length and a staccato note to about half', () => {
      const { transport } = start({
        melodies: [
          track([
            { midi: 72, step: 0, length: 4, articulation: 'legato' },
            { midi: 74, step: 4, length: 4, articulation: 'staccato' },
            { midi: 76, step: 8, length: 4 },
          ]),
        ],
      })
      transport.play()
      advance(4)
      const gates = only('melody').map((e) => e.args[1] as number)
      expect(gates[0]).toBeCloseTo(0.5)
      expect(gates[1]).toBeCloseTo(0.5 * 0.95 * 0.5)
      expect(gates[2]).toBeCloseTo(0.5 * 0.95)
    })

    it('does not let a legato note run into the same pitch struck again', () => {
      const { transport } = start({
        melodies: [
          track([
            { midi: 72, step: 0, length: 8, articulation: 'legato' },
            { midi: 72, step: 4, length: 4 },
          ]),
        ],
      })
      transport.play()
      advance(3)
      expect(only('melody').map((e) => round(e.args[1] as number))).toEqual([0.5, round(0.5 * 0.95)])
    })

    it('caps a legato note at the end of the progression', () => {
      const { transport } = start({ melodies: [track([{ midi: 72, step: 28, length: 12, articulation: 'legato' }])] })
      transport.play()
      advance(5)
      expect(melody()).toEqual([[round(0.08 + 7 * 0.5), 72, round(1 * 0.5)]])
    })

    it('plays a note on the chord boundary from the chord it starts in', () => {
      const { transport } = start({ melodies: [track([{ midi: 72, step: 16, length: 4 }])] })
      transport.play()
      advance(4)
      expect(melody()).toEqual([[round(0.08 + 4 * 0.5), 72, round(0.5 * 0.95)]])
    })
  })

  describe('song mode', () => {
    const three = [chords[0], chords[1], chords[0]]
    const seg = (partId: string, overrides: Partial<PlaybackInputs> = {}, repeat = 1): Segment => ({
      partId,
      inputs: inputs({ bpm: 120, ...overrides }),
      repeat,
    })
    const song = (list: () => Segment[], loop = false, extra: Partial<PlaybackInputs> = {}) => {
      const t = start({ loop, ...extra })
      const segments: [string | null, number][] = []
      const tempos: [number, number][] = []
      const transport = createTransport({
        live: t.live,
        now: () => clock.ms / 1000,
        timers,
        sink,
        onPlaying: (i) => t.playing.push(i),
        onBarStart: () => {},
        onSegment: (partId, rep) => segments.push([partId, rep]),
        onTempo: (bpm) => tempos.push([clock.ms / 1000, bpm]),
      })
      transport.play({ segments: list, loop })
      return { ...t, transport, segments, tempos }
    }
    const chordAts = () => only('chord').map((e) => e.at)
    const kicks = () => played.filter((e) => e.name === 'drum' && e.args[0] === 'kick').map((e) => e.at)

    it('plays a single segment exactly like the live scene', () => {
      const a = start()
      a.transport.play()
      advance(5)
      const live = played.splice(0).map((e) => [e.name, e.at])
      clock.ms = 0
      song(() => [seg('a')])
      advance(5)
      expect(played.map((e) => [e.name, e.at])).toEqual(live)
    })

    it('continues the onsets across two segments with no gap or double hit', () => {
      const { playing, segments } = song(() => [seg('a'), seg('b', { chords: three, bass: [[], [], []] })])
      advance(11)
      expect(chordAts()).toEqual([0.08, 2.08, 4.08, 6.08, 8.08])
      expect(playing).toEqual([null, 0, 1, 0, 1, 2, null])
      expect(segments).toEqual([
        ['a', 0],
        ['b', 0],
        [null, 0],
      ])
    })

    it('keeps drum bars aligned across segments and ends the run', () => {
      song(() => [seg('a', { withDrums: true }), seg('b', { chords: three, bass: [[], [], []], withDrums: true })])
      advance(11)
      expect(kicks()).toEqual([0, 1, 2, 3, 4].flatMap((k) => [0.08, 1.08, 1.33].map((t) => round(t + 2 * k))))
      expect(Math.max(...only('drum').map((e) => e.at))).toBeLessThan(10.08)
    })

    it('switches bass and drums on then off between segments', () => {
      const bass = [[bassNote(0, 4, 36)], [bassNote(0, 4, 36)]]
      song(() => [seg('a', { withBass: true, bass, withDrums: true }), seg('b')])
      advance(8)
      expect(only('bass').map((e) => e.at)).toEqual([0.08, 2.08])
      expect(Math.max(...only('drum').map((e) => e.at))).toBeLessThan(4.08)
      expect(only('drum').length).toBeGreaterThan(0)
      expect(chordAts()).toEqual([0.08, 2.08, 4.08, 6.08])
    })

    it('plays the other way round too', () => {
      song(() => [seg('a'), seg('b', { withDrums: true })])
      advance(5)
      expect(Math.min(...only('drum').map((e) => e.at))).toBeCloseTo(4.08, 6)
    })

    it('plays a repeated segment as many times and reports each repeat', () => {
      const { segments } = song(() => [seg('a', {}, 2), seg('b')])
      advance(11)
      expect(chordAts()).toEqual([0.08, 2.08, 4.08, 6.08, 8.08, 10.08])
      expect(segments.slice(0, 3)).toEqual([
        ['a', 0],
        ['a', 1],
        ['b', 0],
      ])
    })

    it('wraps to the first segment when looping and re-reads the getter each time', () => {
      const getter = vi.fn(() => [seg('a'), seg('b')])
      const { segments, transport } = song(getter, true)
      advance(13)
      expect(segments.map(([id]) => id)).toEqual(['a', 'b', 'a', 'b'])
      expect(transport.running()).toBe(true)
      expect(getter.mock.calls.length).toBeGreaterThanOrEqual(4)
    })

    it('stops at the end when not looping', () => {
      const { transport } = song(() => [seg('a')])
      advance(3.5)
      expect(transport.running()).toBe(true)
      advance(0.4)
      expect(transport.running()).toBe(false)
      advance(1)
      expect(transport.position()).toBeNull()
      expect(chordAts()).toEqual([0.08, 2.08])
    })

    it('applies an edit made between boundaries at the next boundary', () => {
      let second = seg('b', { chordSound: 'keys' })
      song(() => [seg('a'), second])
      advance(1)
      second = seg('b', { chordSound: 'pad' })
      advance(5)
      const sounds = only('chord').map((e) => e.args[3])
      expect(sounds).toEqual(['keys', 'keys', 'pad', 'pad'])
    })

    it('does not tie the bass across a segment boundary', () => {
      const pushed = bassNote(3.5, 0.5, 41, { hold: 2 })
      const first = seg('a', { withBass: true, bass: [[pushed]], chords: [chords[0]] })
      const second = seg('b', {
        withBass: true,
        bass: [[bassNote(0, 1.5, 41, { tied: true })]],
        chords: [chords[1]],
      })
      song(() => [first, second])
      advance(4.5)
      expect(only('bass').map((e) => [e.at, e.args[0], round(e.args[1] as number)])).toEqual([
        [round(0.08 + 1.75), 41, round(0.5 * 0.5 * 0.95)],
        [2.08, 41, round(1.5 * 0.5 * 0.95)],
      ])
    })

    it('caps a melody note at the end of its segment', () => {
      const track: MelodyTrack = {
        kind: 'pianoRoll',
        id: 3,
        name: 'Roll',
        notes: [{ midi: 72, step: 28, length: 12 }],
        sound: 'lead',
        on: true,
        transpose: 0,
      }
      song(() => [seg('a', { melodies: [track] }), seg('b')])
      advance(5)
      expect(only('melody').map((e) => [e.at, round(e.args[1] as number)])).toEqual([
        [round(0.08 + 7 * 0.5), round(1 * 0.5 * 0.95)],
      ])
    })

    it('ignores the improv layer', () => {
      const next = vi.fn<NextNote>(() => ({ note: { midi: 60 }, dir: 1 }))
      song(() => [seg('a')], false, {
        improvOn: true,
        improvLayer: { current: { sound: 'lead', rhythm: IMPROV_RHYTHMS.quarters, next } },
      })
      advance(5)
      expect(next).not.toHaveBeenCalled()
      expect(only('melody')).toEqual([])
    })

    it('reports the song position in the current repeat', () => {
      const { transport } = song(() => [seg('a', {}, 2), seg('b', { chords: three, bass: [[], [], []] })])
      advance(3)
      expect(transport.songPosition()).toEqual({
        partId: 'a',
        rep: 0,
        chordIndex: 1,
        localBeat: expect.closeTo((3 - 0.01 - 2.08) / 0.5 + 4, 6),
      })
      advance(2)
      expect(transport.songPosition()).toMatchObject({ partId: 'a', rep: 1, chordIndex: 0 })
      advance(4)
      expect(transport.songPosition()).toMatchObject({ partId: 'b', rep: 0, chordIndex: 0 })
      expect(transport.position()).toBeCloseTo((9 - 0.01 - 8.08) / 0.5, 6)
    })

    it('keeps the pending timers bounded over many repeats', () => {
      const { transport } = song(() => [seg('a', { withDrums: true }, 64), seg('b', { withDrums: true }, 64)], true)
      let peak = 0
      for (let i = 0; i < 40 * 120; i++) {
        advance(0.025)
        peak = Math.max(peak, transport.pendingTimers())
      }
      expect(peak).toBeLessThan(20)
    })

    it('stops mid-song and silences the scheduler', () => {
      const { transport, segments } = song(() => [seg('a'), seg('b')], true)
      advance(3)
      transport.stop()
      const before = played.length
      advance(5)
      expect(played.length).toBe(before)
      expect(transport.running()).toBe(false)
      expect(transport.songPosition()).toBeNull()
      expect(transport.pendingTimers()).toBe(0)
      expect(segments.at(-1)).toEqual([null, 0])
    })

    describe('with a tempo of its own per part', () => {
      const slow = (partId: string, overrides: Partial<PlaybackInputs> = {}, repeat = 1) =>
        seg(partId, { bpm: 60, ...overrides }, repeat)
      const bars = (bpm: number, count: number, first: number) =>
        Array.from({ length: count }, (_, k) => first + (k * 240) / bpm)
      const kickOffsets = [0, 1, 1.25]
      const kicksOf = (bpm: number, count: number, first: number) =>
        bars(bpm, count, first).flatMap((t) => kickOffsets.map((o) => round(t + (o * 120) / bpm)))

      it('slows down at the boundary with no gap or doubled chord', () => {
        song(() => [seg('a'), slow('b')])
        advance(13)
        expect(chordAts()).toEqual([0.08, 2.08, 4.08, 8.08])
        expect(only('chord').map((e) => round(e.args[1] as number))).toEqual([2, 2, 4, 4])
      })

      it('speeds up at the boundary with no gap or doubled chord', () => {
        song(() => [slow('a'), seg('b')])
        advance(13)
        expect(chordAts()).toEqual([0.08, 4.08, 8.08, 10.08])
      })

      it('restarts the drum bars at the new tempo and cuts none short or twice', () => {
        song(() => [seg('a', { withDrums: true }), slow('b', { withDrums: true })])
        advance(13)
        expect(kicks()).toEqual([...kicksOf(120, 2, 0.08), ...kicksOf(60, 2, 4.08)])
        expect(Math.max(...only('drum').map((e) => e.at))).toBeLessThan(12.08)

        resetPlayback()
        song(() => [slow('a', { withDrums: true }), seg('b', { withDrums: true })])
        advance(13)
        expect(kicks()).toEqual([...kicksOf(60, 2, 0.08), ...kicksOf(120, 2, 8.08)])
      })

      it('scales a melody note to the tempo of its own part', () => {
        const track: MelodyTrack = {
          kind: 'pianoRoll',
          id: 3,
          name: 'Roll',
          notes: [{ midi: 72, step: 0, length: 4 }],
          sound: 'lead',
          on: true,
          transpose: 0,
        }
        song(() => [seg('a'), slow('b', { melodies: [track] })])
        advance(10)
        expect(only('melody').map((e) => [e.at, round(e.args[1] as number)])).toEqual([[4.08, round(1 * 1 * 0.95)]])
      })

      it('keeps the tempo of a scene shared by two parts, across repeats and the loop wrap', () => {
        const fast = seg('a', {}, 2).inputs
        const low = slow('b').inputs
        const { tempos, segments } = song(
          () => [
            { partId: 'a', inputs: fast, repeat: 2 },
            { partId: 'b', inputs: low, repeat: 1 },
          ],
          true,
        )
        advance(21)
        expect(segments.map(([id, rep]) => `${id}${rep}`)).toEqual(['a0', 'a1', 'b0', 'a0', 'a1'])
        expect(chordAts()).toEqual([0.08, 2.08, 4.08, 6.08, 8.08, 12.08, 16.08, 18.08, 20.08])
        expect(tempos.map(([, bpm]) => bpm)).toEqual([120, 120, 60, 120, 120])
      })

      it('sets the tempo when the part becomes audible, not when it is scheduled', () => {
        const { tempos } = song(() => [seg('a'), slow('b')])
        advance(13)
        const starts = [0.08, 4.08]
        expect(tempos).toHaveLength(2)
        tempos.forEach(([at], i) => {
          expect(at).toBeGreaterThanOrEqual(starts[i] + sink.latency)
          expect(at).toBeLessThan(starts[i] + sink.latency + 0.05)
        })
      })

      it('does not set a tempo after a stop', () => {
        const { transport, tempos } = song(() => [seg('a'), slow('b')])
        advance(2)
        transport.stop()
        advance(5)
        expect(tempos.map(([, bpm]) => bpm)).toEqual([120])
      })

      it('reports the song position in beats of the sounding part', () => {
        const { transport } = song(() => [seg('a'), slow('b')])
        advance(6)
        expect(transport.songPosition()).toMatchObject({ partId: 'b', chordIndex: 0 })
        expect(transport.position()).toBeCloseTo((6 - 0.01 - 4.08) / 1, 6)
      })
    })

    it('ends straight away on an empty song', () => {
      const { transport, playing } = song(() => [])
      advance(1)
      expect(transport.running()).toBe(false)
      expect(only('chord')).toEqual([])
      expect(playing.at(-1)).toBeNull()
    })
  })
})
