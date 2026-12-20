import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDrone } from '../song/scene'
import { advance, chords, clock, inputs, played, resetPlayback, sink, timers } from '../test/playback'
import { createTransport, type DroneEvent, type DroneInputs, type PlaybackInputs, type Segment } from './transport'

// 120 bpm: a bar lasts 2 s, the run starts 80 ms in.
const BAR = 2
const T0 = 0.08
const VOICINGS = [
  [67, 60, 52, 45],
  [65, 60, 52, 45],
]

const drone = (patch = defaultDrone()): DroneInputs => ({ patch, voicings: VOICINGS })

const events = () => played.filter((e) => e.name === 'drone').map((e) => ({ at: e.at, ...(e.args[0] as DroneEvent) }))
const ofType = <T extends DroneEvent['type']>(type: T) =>
  events().filter((e): e is { at: number } & Extract<DroneEvent, { type: T }> => e.type === type)

function start(overrides: Partial<PlaybackInputs> = {}) {
  const live = { current: inputs({ bpm: 120, drone: drone(), ...overrides }) }
  const transport = createTransport({
    live,
    now: () => clock.ms / 1000,
    timers,
    sink,
    onPlaying: () => {},
    onBarStart: () => {},
  })
  return { live, transport }
}

beforeEach(() => {
  resetPlayback()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('drone events', () => {
  it('starts with the fade in and sends the notes and the clock at every chord', () => {
    const { transport } = start()
    transport.play()
    advance(3)
    const base = defaultDrone()
    expect(ofType('patch')).toEqual([{ at: T0, type: 'patch', patch: base, fade: base.notes.fadeIn * BAR }])
    expect(ofType('notes')).toEqual([
      { at: T0, type: 'notes', voices: VOICINGS[0], glide: base.notes.glide * BAR },
      { at: T0 + BAR, type: 'notes', voices: VOICINGS[1], glide: base.notes.glide * BAR },
    ])
    expect(ofType('clock')).toEqual([
      { at: T0, type: 'clock', bars: 0, bpm: 120, beats: 4 },
      { at: T0 + BAR, type: 'clock', bars: 1, bpm: 120, beats: 4 },
    ])
  })

  it('keeps the same patch across loops and keeps counting bars', () => {
    const { transport } = start({ loop: true })
    transport.play()
    advance(9)
    expect(ofType('patch')).toHaveLength(1)
    expect(ofType('clock').map((e) => e.bars)).toEqual([0, 1, 2, 3, 4])
    expect(ofType('release')).toEqual([])
  })

  it('releases with the fade out when a run that does not loop ends', () => {
    const { transport } = start()
    transport.play()
    advance(6)
    expect(ofType('release')).toEqual([{ at: T0 + 2 * BAR, type: 'release', fade: defaultDrone().notes.fadeOut * BAR }])
  })

  it('starts on the chord playback starts at, clocked from its place in the progression', () => {
    const { transport } = start()
    transport.play({ startAt: 4 })
    advance(1)
    expect(ofType('notes')[0].voices).toEqual(VOICINGS[1])
    expect(ofType('clock')[0].bars).toBe(1)
  })

  it('sends an edit made while the scene plays right away, with a short crossfade', () => {
    const { live, transport } = start({ loop: true })
    transport.play()
    advance(0.5)
    const patch = { ...defaultDrone(), puck: [0.9, 0.1] as [number, number] }
    live.current = { ...live.current, drone: drone(patch) }
    advance(0.1)
    expect(ofType('patch').map((e) => [e.patch, e.fade])).toEqual([
      [defaultDrone(), defaultDrone().notes.fadeIn * BAR],
      [patch, 0.1],
    ])
  })

  it('releases at once when the drone is removed while the scene plays', () => {
    const { live, transport } = start({ loop: true })
    transport.play()
    advance(0.5)
    live.current = { ...live.current, drone: null }
    advance(0.1)
    expect(ofType('release')).toHaveLength(1)
    expect(ofType('release')[0].at).toBeCloseTo(0.5, 1)
  })

  it('does not play the drone with the main layers off', () => {
    const { transport } = start({ mainOn: false, improvOn: true })
    transport.play()
    advance(3)
    expect(events()).toEqual([])
  })

  describe('in a song', () => {
    const seg = (partId: string, d: DroneInputs | null): Segment => ({
      partId,
      inputs: inputs({ bpm: 120, drone: d, chords }),
      repeat: 1,
    })

    it('glides into the next part drone, releases before a part without one, and starts again after', () => {
      const other = drone({ ...defaultDrone(), filter: 'bandpass' })
      const parts = [seg('a', drone()), seg('b', other), seg('c', null), seg('d', drone())]
      const { transport } = start()
      transport.play({ segments: () => parts })
      advance(17)
      const base = defaultDrone()
      expect(ofType('patch').map((e) => [e.at, e.fade])).toEqual([
        [T0, base.notes.fadeIn * BAR],
        [T0 + 2 * BAR, base.notes.glide * BAR],
        [T0 + 6 * BAR, base.notes.fadeIn * BAR],
      ])
      expect(ofType('release').map((e) => e.at)).toEqual([T0 + 4 * BAR, T0 + 8 * BAR])
    })

    it('keeps the bars played when the tempo changes, and clocks the new part at its own tempo', () => {
      const d = drone()
      const slow = { ...seg('b', d), inputs: inputs({ bpm: 60, drone: d, chords }) }
      const { transport } = start()
      transport.play({ segments: () => [seg('a', d), slow, seg('c', d)] })
      advance(15)
      expect(ofType('patch')).toHaveLength(1)
      expect(ofType('clock').map((e) => [e.at, e.bars, e.bpm])).toEqual([
        [T0, 0, 120],
        [T0 + BAR, 1, 120],
        [T0 + 2 * BAR, 2, 60],
        [T0 + 4 * BAR, 3, 60],
        [T0 + 6 * BAR, 4, 120],
        [T0 + 7 * BAR, 5, 120],
      ])
      expect(ofType('notes').map((e) => e.glide)).toEqual(
        [1, 1, 2, 2, 1, 1].map((bar) => defaultDrone().notes.glide * bar * BAR),
      )
    })

    it('does not restart a part that repeats', () => {
      const d = drone()
      const { transport } = start()
      transport.play({ segments: () => [{ ...seg('a', d), repeat: 3 }] })
      advance(13)
      expect(ofType('patch')).toHaveLength(1)
      expect(ofType('release').map((e) => e.at)).toEqual([T0 + 6 * BAR])
    })
  })

  it('stops the drone with everything else', () => {
    const { transport } = start({ loop: true })
    transport.play()
    advance(1)
    transport.stop()
    expect(sink.stopAll).toHaveBeenCalled()
  })
})

describe('drone clock in 3/4', () => {
  // 120 bpm: a bar of 3 beats lasts 1.5 s, a chord of half a 6/8 bar 0.75 s.
  it('counts one bar per 3 beats and tells the drone the bar length', () => {
    const { transport } = start({ loop: true, meter: '6/8', changes: 'half' })
    transport.play()
    advance(2.3)
    expect(ofType('clock')).toEqual([
      { at: T0, type: 'clock', bars: 0, bpm: 120, beats: 3 },
      { at: T0 + 0.75, type: 'clock', bars: 0.5, bpm: 120, beats: 3 },
      { at: T0 + 1.5, type: 'clock', bars: 1, bpm: 120, beats: 3 },
      { at: T0 + 2.25, type: 'clock', bars: 1.5, bpm: 120, beats: 3 },
    ])
  })

  it('reads the clock as heard in bars of 3 beats', () => {
    const { transport } = start({ loop: true, meter: '3/4' })
    transport.play()
    advance(T0 + sink.latency + 0.75)
    expect(transport.droneBars()).toBeCloseTo(0.5, 1)
    advance(1.5)
    expect(transport.droneBars()).toBeCloseTo(1.5, 1)
  })
})

describe('drone clock as heard', () => {
  it('counts bars from the run start, latency included, and is null without a drone', () => {
    const { transport } = start({ loop: true })
    expect(transport.droneBars()).toBeNull()
    transport.play()
    advance(T0 + sink.latency + BAR / 2)
    expect(transport.droneBars()).toBeCloseTo(0.5, 1)
    advance(BAR)
    expect(transport.droneBars()).toBeCloseTo(1.5, 1)
    transport.stop()
    expect(transport.droneBars()).toBeNull()
  })
})

describe('follow hits', () => {
  it('reports the notes of the other modules while the drone sounds', () => {
    const { transport } = start({ withDrums: true, withBass: true, bass: [[], []] })
    transport.play()
    advance(1)
    const hits = ofType('hit')
    expect(hits.some((h) => h.kind === 'chord')).toBe(true)
    expect(hits.some((h) => h.kind === 'drum' && h.kick)).toBe(true)
    expect(hits.some((h) => h.kind === 'drum' && !h.kick)).toBe(true)
    expect(hits[0].at).toBeCloseTo(T0)
  })

  it('reports nothing without a drone', () => {
    const { transport } = start({ withDrums: true, drone: null })
    transport.play()
    advance(1)
    expect(ofType('hit')).toEqual([])
  })
})
