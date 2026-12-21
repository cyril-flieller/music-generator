import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDrone } from '../song/scene'
import { advance, bassNote, chords, clock, inputs, played, resetPlayback, round, sink, timers } from '../test/playback'
import type { SceneDrone } from '../theory/droneTypes'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { DEFAULT_GATE } from '../theory/time'
import {
  createTransport,
  type DroneEvent,
  type HeardNote,
  type PlaybackInputs,
  type Segment,
  type Transport,
} from './transport'

// 120 bpm: a beat lasts 0.5 s and a bar of four beats 2 s. A run starts 80 ms in, the sink hears 10 ms late.
const BEAT = 0.5
const BAR = 2
const T0 = 0.08
const LATENCY = 0.01

const VOICINGS = [
  [67, 60, 52, 45],
  [65, 60, 52, 45],
]

const quick = (): SceneDrone => {
  const base = defaultDrone()
  return { ...base, notes: { ...base.notes, fadeIn: 0.25, glide: 0.25, fadeOut: 1 } }
}

function start(overrides: Partial<PlaybackInputs> = {}) {
  const live = { current: inputs({ bpm: 120, ...overrides }) }
  const playing: (number | null)[] = []
  const paused: boolean[] = []
  const segments: [string | null, number][] = []
  const transport: Transport = createTransport({
    live,
    now: () => clock.ms / 1000,
    timers,
    sink,
    onPlaying: (i) => playing.push(i),
    onBarStart: () => {},
    onSegment: (partId, rep) => segments.push([partId, rep]),
    onPaused: (p) => paused.push(p),
  })
  return { live, transport, playing, paused, segments }
}

const only = (name: string) => played.filter((e) => e.name === name)
const events = () => played.filter((e) => e.name === 'drone').map((e) => ({ at: e.at, ...(e.args[0] as DroneEvent) }))
const ofType = <T extends DroneEvent['type']>(type: T) =>
  events().filter((e): e is { at: number } & Extract<DroneEvent, { type: T }> => e.type === type)

// Plays for a second, which puts the playhead 1.82 beats in (0.01 s of latency and the 0.08 s start are not music yet), pauses,
// lets three seconds go by and returns the beat it paused at.
function pausedAfterASecond(t: ReturnType<typeof start>) {
  t.transport.play()
  advance(1)
  const beat = t.transport.position() as number
  t.transport.pause()
  advance(3)
  played.length = 0
  return beat
}

beforeEach(() => {
  resetPlayback()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('pause', () => {
  it('silences the run and holds the position, the chord and the paused state', () => {
    const t = start({ loop: true })
    t.transport.play()
    advance(1)
    const beat = t.transport.position()
    expect(beat).toBeCloseTo((1 - LATENCY - T0) / BEAT, 6)
    sink.stopAll.mockClear()
    t.transport.pause()
    expect(sink.stopAll).toHaveBeenCalledOnce()
    expect(t.transport.paused()).toBe(true)
    expect(t.transport.running()).toBe(false)
    expect(t.paused).toEqual([true])
    expect(t.playing.at(-1)).toBe(0)
    played.length = 0
    advance(6)
    expect(played).toEqual([])
    expect(t.transport.position()).toBe(beat)
    expect(t.playing.at(-1)).toBe(0)
    expect(t.transport.pendingTimers()).toBe(0)
  })

  it('does nothing while stopped or already paused', () => {
    const t = start()
    t.transport.pause()
    expect(t.transport.paused()).toBe(false)
    expect(t.paused).toEqual([])
    t.transport.play()
    advance(0.5)
    t.transport.pause()
    sink.stopAll.mockClear()
    t.transport.pause()
    expect(sink.stopAll).not.toHaveBeenCalled()
    expect(t.paused).toEqual([true])
  })

  it('goes back to stopped with stop(), which forgets the position', () => {
    const t = start()
    pausedAfterASecond(t)
    t.transport.stop()
    expect(t.transport.paused()).toBe(false)
    expect(t.transport.position()).toBeNull()
    expect(t.paused).toEqual([true, false])
    expect(t.playing.at(-1)).toBeNull()
    t.transport.resume()
    advance(1)
    expect(played).toEqual([])
  })

  it('goes back to stopped when something else is played', () => {
    const t = start()
    pausedAfterASecond(t)
    t.transport.play()
    expect(t.transport.paused()).toBe(false)
    expect(t.paused).toEqual([true, false])
    advance(0.5)
    expect(t.transport.position()).toBeCloseTo((0.5 - LATENCY - T0) / BEAT, 6)
  })

  it('pauses before the first sound is heard, at the beat the run started on', () => {
    const t = start()
    t.transport.play({ startAt: 4 })
    advance(0.05)
    t.transport.pause()
    expect(t.transport.position()).toBe(4)
    expect(t.playing.at(-1)).toBe(1)
  })
})

describe('resume on a scene', () => {
  it('starts at the paused beat, not at the chord start, and plays nothing before it', () => {
    const t = start({ withBass: true, bass: [[bassNote(0, 1, 36), bassNote(2, 1, 38)], [bassNote(0, 4, 41)]] })
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(0.2)
    expect(t.transport.paused()).toBe(false)
    expect(t.paused).toEqual([true, false])
    expect(t.transport.running()).toBe(true)
    expect(played.every((e) => e.at >= at - 1e-3)).toBe(true)
    // The bass note of beat 0 is over, the one of beat 2 is yet to come.
    expect(only('bass').map((e) => [e.args[0], round(e.at - at)])).toEqual([[38, round((2 - beat) * BEAT)]])
  })

  it('strikes again the chord that rings, from the paused beat, for what is left of it, and not twice', () => {
    const t = start()
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(3)
    const left = (4 - beat) * BEAT
    expect(only('chord').map((e) => [e.args[0], e.at, round(e.args[1] as number)])).toEqual([
      [chords[0] && expect.any(Array), round(at), round(left)],
      [expect.any(Array), round(at + left), 2],
    ])
  })

  it('strikes again the hit that rings, and plays the next hits as they come', () => {
    const t = start({ chordRhythm: 'halves' })
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(1)
    const hits = only('chord').map((e) => [round(e.at - at), round(e.args[1] as number)])
    expect(hits.slice(0, 2)).toEqual([
      [0, round((2 - beat) * BEAT)],
      [round((2 - beat) * BEAT), 1],
    ])
  })

  it('keeps counting from the paused position: the playhead holds until it is heard, then moves on', () => {
    const t = start()
    const beat = pausedAfterASecond(t)
    t.transport.resume()
    expect(t.transport.position()).toBe(beat)
    advance(0.5)
    expect(t.transport.position()).toBeCloseTo(beat + (0.5 - LATENCY - T0) / BEAT, 6)
    expect(t.playing.slice(-2)).toEqual([0, 0])
  })

  it('does not report the notes already heard again, nor restart the pass', () => {
    const heard: HeardNote[] = []
    const t = start({
      withBass: true,
      bass: [[bassNote(0, 4, 36)], [bassNote(0, 4, 38)]],
      onBassNote: (n) => heard.push(n),
    })
    t.transport.play()
    advance(1)
    const first = heard.length
    expect(first).toBe(1)
    t.transport.pause()
    advance(1)
    t.transport.resume()
    advance(0.2)
    // The bass note that rings is struck again, in full view of the strip that already shows it.
    expect(only('bass').some((e) => e.args[0] === 36)).toBe(true)
    expect(heard).toHaveLength(first)
    advance(3)
    expect(heard.map((n) => [n.midi, n.loop])).toEqual([
      [36, heard[0].loop],
      [38, heard[0].loop],
    ])
  })

  it('shortens a bass note that rings to what is left of it', () => {
    const t = start({ withBass: true, bass: [[bassNote(0, 4, 36)], [bassNote(0, 4, 38)]] })
    const beat = pausedAfterASecond(t)
    t.transport.resume()
    advance(0.2)
    const [note] = only('bass')
    expect(note.args[0]).toBe(36)
    expect(note.args[1]).toBeCloseTo((4 * DEFAULT_GATE - beat) * BEAT, 6)
  })

  it('plays the drums from the paused beat, on the bars they already had', () => {
    const t = start({ withDrums: true, drumRows: patternRows(DRUM_PATTERNS.rock) })
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(2.5)
    const kicks = played.filter((e) => e.name === 'drum' && e.args[0] === 'kick').map((e) => round(e.at - at))
    // Kicks at 0, 1 and 1.25 s of every bar, the paused beat is 0.91 s into the first one.
    const into = beat * BEAT
    const expected = [1, 1.25, 2, 3, 3.25].map((s) => round(s - into)).filter((s) => s >= 0)
    expect(kicks).toEqual(expected)
  })

  it('keeps the melody notes that ring from an earlier chord, and drops the ones that are over', () => {
    const track = {
      kind: 'pianoRoll' as const,
      id: 1,
      name: 'Lead',
      on: true,
      transpose: 0,
      sound: 'lead',
      // Steps are 32nds: a note from beat 0 to 3, one from beat 2 to 2.5, one starting at beat 4.
      notes: [
        { midi: 72, step: 0, length: 24 },
        { midi: 74, step: 16, length: 4 },
        { midi: 76, step: 32, length: 8 },
      ],
    }
    const t = start({ melodies: [track] })
    t.transport.play()
    advance(1)
    const beat = t.transport.position() as number
    t.transport.pause()
    advance(1)
    played.length = 0
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(3)
    const melody = only('melody').map((e) => [e.args[0], round(e.at - at), round(e.args[1] as number)])
    expect(melody).toEqual([
      [72, 0, round((3 - beat) * BEAT)],
      [74, round((2 - beat) * BEAT), round(0.5 * BEAT)],
      [76, round((4 - beat) * BEAT), round(BEAT)],
    ])
  })

  it('does not replay a note that was cut short by its own pitch and already ended, only the one that still rings', () => {
    const track = {
      kind: 'pianoRoll' as const,
      id: 1,
      name: 'Lead',
      on: true,
      transpose: 0,
      sound: 'lead',
      notes: [
        { midi: 72, step: 0, length: 16 },
        { midi: 72, step: 8, length: 24 },
      ],
    }
    const t = start({ melodies: [track] })
    t.transport.play()
    advance(1.2)
    const beat = t.transport.position() as number
    expect(beat).toBeGreaterThan(2)
    t.transport.pause()
    advance(1)
    played.length = 0
    t.transport.resume()
    advance(2)
    const melody = only('melody')
    expect(melody).toHaveLength(1)
    expect(melody[0].args[1]).toBeCloseTo((4 - beat) * BEAT, 6)
  })

  it('resumes on the chord that holds the beat when the progression changed meanwhile', () => {
    const t = start({ loop: true })
    pausedAfterASecond(t)
    t.live.current = inputs({ bpm: 120, chords: [chords[0]], bass: [[]], loop: true })
    t.transport.resume()
    advance(0.5)
    expect(t.playing.at(-1)).toBe(0)
    expect(only('chord')).toHaveLength(1)
  })

  it('starts the progression over when the paused beat is past its end', () => {
    const t = start({ loop: true })
    t.transport.play({ startAt: 4 })
    advance(1.5)
    t.transport.pause()
    advance(1)
    played.length = 0
    t.live.current = inputs({ bpm: 120, chords: [chords[0]], bass: [[]], loop: true })
    t.transport.resume()
    advance(0.5)
    expect(t.transport.position()).toBeCloseTo((0.5 - LATENCY - T0) / BEAT, 6)
  })

  it('pauses again right after a resume without losing the place', () => {
    const t = start()
    const beat = pausedAfterASecond(t)
    t.transport.resume()
    advance(0.05)
    t.transport.pause()
    expect(t.transport.position()).toBe(beat)
    t.transport.resume()
    advance(0.5)
    expect(t.transport.position()).toBeCloseTo(beat + (0.5 - LATENCY - T0) / BEAT, 6)
  })

  it('keeps a loop going over the end of the progression after a resume', () => {
    const t = start({ loop: true })
    pausedAfterASecond(t)
    t.transport.resume()
    advance(7)
    expect(only('chord').length).toBeGreaterThanOrEqual(4)
    expect(t.transport.running()).toBe(true)
  })

  it('ends a run that does not loop after the chords left', () => {
    const t = start()
    pausedAfterASecond(t)
    t.transport.resume()
    advance(5)
    expect(t.transport.running()).toBe(false)
    expect(t.playing.at(-1)).toBeNull()
  })
})

describe('drone across a pause', () => {
  const droned = (overrides: Partial<PlaybackInputs> = {}) =>
    start({ drone: { patch: quick(), voicings: VOICINGS }, ...overrides })

  it('comes back with its patch, a short fade in, the clock where it was and the notes of the chord', () => {
    const t = droned()
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(0.5)
    expect(ofType('patch')).toEqual([{ at: round(at), type: 'patch', patch: quick(), fade: expect.any(Number) }])
    expect(ofType('patch')[0].fade).toBeLessThanOrEqual(0.3)
    const [clockEvent] = ofType('clock')
    expect(clockEvent.at).toBe(round(at))
    expect(clockEvent.bars).toBeCloseTo(beat / 4, 6)
    expect(ofType('notes')[0]).toMatchObject({ at: round(at), voices: VOICINGS[0] })
  })

  it('fades out with the end of the scene, which did not move', () => {
    const t = droned()
    const beat = pausedAfterASecond(t)
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(6)
    const end = at + (8 - beat) * BEAT
    expect(ofType('release')).toEqual([{ at: round(end - BAR), type: 'release', fade: BAR }])
    expect(ofType('patch')).toHaveLength(1)
  })

  it('fades out for what is left when it resumes inside the fade out', () => {
    const t = droned()
    t.transport.play({ startAt: 4 })
    advance(1.6)
    const beat = t.transport.position() as number
    expect(beat).toBeGreaterThan(7)
    t.transport.pause()
    advance(1)
    played.length = 0
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    advance(2)
    const [release] = ofType('release')
    expect(release.at).toBeCloseTo(at, 3)
    expect(release.fade).toBeCloseTo((8 - beat) * BEAT, 3)
  })

  it('does not fade a loop at the end of a pass', () => {
    const t = droned({ loop: true })
    pausedAfterASecond(t)
    t.transport.resume()
    advance(9)
    expect(ofType('release')).toEqual([])
  })

  it('counts the bars of the drone on from the pause', () => {
    const t = droned({ loop: true })
    t.transport.play()
    advance(1)
    const before = t.transport.droneBars() as number
    t.transport.pause()
    expect(t.transport.droneBars()).toBe(before)
    advance(2)
    t.transport.resume()
    advance(0.5)
    expect(t.transport.droneBars()).toBeCloseTo(before + (0.5 - LATENCY - T0) / BAR, 3)
  })
})

describe('song', () => {
  const seg = (partId: string, overrides: Partial<PlaybackInputs> = {}, repeat = 1): Segment => ({
    partId,
    inputs: inputs({ bpm: 120, ...overrides }),
    repeat,
  })
  // Part a is two bars played twice, part b one bar.
  const a = () => seg('a', {}, 2)
  const b = () => seg('b', { chords: [chords[0]], bass: [[]] })

  const play = (list: () => Segment[] = () => [a(), b()]) => {
    const t = start()
    t.transport.play({ segments: list, loop: false })
    return t
  }

  it('holds the part, the repeat, the chord and the position', () => {
    const t = play()
    advance(5.5)
    const heard = t.transport.songPosition()
    expect(heard).toMatchObject({ partId: 'a', rep: 1, chordIndex: 0 })
    t.transport.pause()
    advance(4)
    expect(t.transport.songPosition()).toEqual(heard)
    expect(t.transport.position()).toBe(heard?.localBeat)
    expect(t.segments.at(-1)).toEqual(['a', 1])
    expect(t.playing.at(-1)).toBe(0)
  })

  it('resumes in the same repeat of the same part, mid-chord, and goes on through the rest of the song', () => {
    const t = play()
    advance(5.5)
    const paused = t.transport.songPosition()!
    t.transport.pause()
    advance(2)
    played.length = 0
    t.segments.length = 0
    const at = clock.ms / 1000 + T0
    t.transport.resume()
    expect(t.transport.songPosition()).toEqual(paused)
    advance(8)
    expect(t.segments).toEqual([
      ['a', 1],
      ['b', 0],
      [null, 0],
    ])
    const left = (4 - paused.localBeat) * BEAT
    // The chord that rings is struck again at once, then the second chord of the repeat and the chord of part b.
    expect(only('chord').map((e) => round(e.at - at))).toEqual([0, round(left), round(left + BAR)])
    expect(only('chord')[0].args[1]).toBeCloseTo(left, 6)
    expect(t.transport.running()).toBe(false)
  })

  it('wraps a looping song after its last part', () => {
    const t = start({ loop: true })
    t.transport.play({ segments: () => [b()], loop: true })
    advance(1)
    t.transport.pause()
    t.segments.length = 0
    t.transport.resume()
    advance(6)
    expect(t.segments.length).toBeGreaterThanOrEqual(3)
    expect(t.segments.every(([id, rep]) => id === 'b' && rep === 0)).toBe(true)
    expect(t.transport.running()).toBe(true)
  })

  it('starts the song over when the part it was in is gone', () => {
    let list = [a(), b()]
    const t = play(() => list)
    advance(5.5)
    t.transport.pause()
    list = [b()]
    t.segments.length = 0
    t.transport.resume()
    advance(0.5)
    expect(t.segments).toEqual([['b', 0]])
    expect(t.transport.songPosition()).toMatchObject({ partId: 'b' })
  })

  it('keeps a repeat that no longer exists within the part', () => {
    let list = [a(), b()]
    const t = play(() => list)
    advance(5.5)
    t.transport.pause()
    list = [seg('a', {}, 1), b()]
    t.segments.length = 0
    t.transport.resume()
    advance(0.5)
    expect(t.segments).toEqual([['a', 0]])
  })
})
