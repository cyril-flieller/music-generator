// @vitest-environment jsdom
import { act as rtlAct, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CMAJ,
  advance as advanceClock,
  bassNote,
  chords,
  inputs,
  played,
  resetPlayback,
  round,
  sink,
  type Played,
} from '../test/playback'
import { IMPROV_RHYTHMS, type ImprovRhythm } from '../theory/improvLine'
import type { NextNote } from '../theory/melody'
import { usePlayback, type ImprovLayer, type PlaybackInputs, type Segment } from './usePlayback'

vi.mock('../audio', async () => {
  const h = await import('../test/playback')
  return {
    LATENCY: h.sink.latency,
    audioTime: () => h.clock.ms / 1000,
    trackBus: h.sink.trackBus,
    stopAll: h.sink.stopAll,
    sendDrone: h.sink.drone,
    setTempo: () => {},
    stopDrone: () => {},
    playChord: h.sink.playChord,
    playBass: h.sink.playBass,
    playDrum: h.sink.playDrum,
    playMelody: h.sink.playMelody,
  }
})

const act = (fn: () => void) =>
  rtlAct(() => {
    fn()
  })
const advance = (seconds: number) => advanceClock(seconds, act)

// Every sound that was started, as [absolute start time, kind, ...what].
const heard = (kinds: Played['name'][] = ['chord', 'bass', 'drum', 'melody']) =>
  played
    .filter((p) => kinds.includes(p.name))
    .map((p) => {
      const what =
        p.name === 'chord'
          ? [p.args[0], p.args[1]]
          : p.name === 'bass'
            ? [p.args[0], round(p.args[1] as number)]
            : p.name === 'drum'
              ? [p.args[0]]
              : [p.args[0], round(p.args[1] as number), p.args[4]]
      return [p.at, p.name, ...what]
    })

const mount = (initial: PlaybackInputs) => {
  const history = { playing: [] as (number | null)[], barStart: [] as number[], segment: [] as unknown[] }
  const track = <T>(list: T[], value: T) => {
    if (list.length === 0 || !Object.is(list[list.length - 1], value)) list.push(value)
  }
  const { result } = renderHook(
    (next: PlaybackInputs) => {
      const hook = usePlayback(next)
      track(history.playing, hook.playing)
      track(history.barStart, hook.barStart)
      track(history.segment, hook.segment)
      return hook
    },
    { initialProps: initial },
  )
  return {
    hook: () => result.current,
    history,
    resetHistory: () => {
      history.playing.length = history.barStart.length = history.segment.length = 0
    },
  }
}

const bassBar = [bassNote(0, 4, 36)]

describe('transport tick loop', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetPlayback()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const F_MAJ = [53, 57, 60]
  const twoChords = (overrides: Partial<PlaybackInputs> = {}) =>
    inputs({
      bpm: 120,
      bass: [bassBar, bassBar],
      voicingFor: (i) => ({ midi: i === 0 ? CMAJ : F_MAJ }),
      ...overrides,
    })

  it('plays each chord on its bar and ends the run when not looping', () => {
    const onEnd = vi.fn()
    const onImprovNote = vi.fn()
    const view = mount(twoChords({ withBass: true, withDrums: true, onEnd, onImprovNote }))
    act(() => view.hook().play())
    advance(4)
    expect(onEnd).not.toHaveBeenCalled()
    advance(0.1)
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(onImprovNote).toHaveBeenLastCalledWith(null)

    expect(heard(['chord', 'bass'])).toEqual([
      [0.08, 'chord', CMAJ, 2],
      [0.08, 'bass', 36, 1.9],
      [2.08, 'chord', F_MAJ, 2],
      [2.08, 'bass', 36, 1.9],
    ])
    expect(heard(['drum'])).toHaveLength(26)
    expect(view.history.playing).toEqual([null, 0, 1, null])
    expect(view.history.barStart).toEqual([0, 0.09, 2.09])
  })

  it('reports the playhead in beats while the progression runs', () => {
    const view = mount(twoChords())
    act(() => view.hook().play())
    advance(1)
    expect(view.hook().position()).toBeCloseTo((1 - 0.01 - 0.08) / 0.5, 6)
    advance(0.5)
    expect(view.hook().position()).toBeCloseTo((1.5 - 0.01 - 0.08) / 0.5, 6)
  })

  it('reports not running once the last bar is queued but keeps the playhead until it has sounded', () => {
    const view = mount(twoChords())
    act(() => view.hook().play())
    advance(3)
    expect(view.hook().running()).toBe(false)
    expect(view.hook().position()).toBeCloseTo((3 - 0.01 - 0.08) / 0.5, 6)
    advance(1.2)
    expect(view.hook().position()).toBeNull()
  })

  it('keeps cycling the chords while looping', () => {
    const onEnd = vi.fn()
    const view = mount(twoChords({ loop: true, withBass: true, onEnd }))
    act(() => view.hook().play())
    advance(6.5)
    expect(heard(['chord']).map((e) => [e[0], e[2]])).toEqual([
      [0.08, CMAJ],
      [2.08, F_MAJ],
      [4.08, CMAJ],
      [6.08, F_MAJ],
    ])
    expect(view.history.playing).toEqual([null, 0, 1, 0, 1])
    expect(view.history.barStart).toEqual([0, 0.09, 2.09, 4.09, 6.09])
    expect(view.hook().running()).toBe(true)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('places pushed changes half a beat early and starts the carried-over hit on the change', () => {
    const view = mount(
      inputs({ bpm: 120, changes: 'push', chords: [...chords, chords[0]], bass: [[], [], []], loop: false }),
    )
    act(() => view.hook().play())
    advance(7)
    expect(heard(['chord']).map((e) => [e[0], e[3]])).toEqual([
      [0.08, 2],
      [1.83, 0.25],
      [2.08, 2],
      [3.83, 0.25],
      [4.08, 2],
    ])
    expect(view.history.playing).toEqual([null, 0, 1, 2, null])
  })

  it('starts again on the first chord after a stop part-way through, and shows no chord while stopped', () => {
    const view = mount(twoChords({ loop: true }))
    act(() => view.hook().play())
    advance(2.5)
    expect(view.hook().playing).toBe(1)
    act(() => view.hook().stop())
    expect(view.hook().playing).toBeNull()
    played.length = 0
    view.resetHistory()
    act(() => view.hook().play())
    advance(0.5)
    expect(view.history.playing).toEqual([null, 0])
    expect(heard(['chord']).map((e) => e[2])).toEqual([CMAJ])
  })

  describe('startAt', () => {
    it('starts at the chord that begins at that beat, then loops over the whole progression', () => {
      const view = mount(twoChords({ loop: true }))
      act(() => view.hook().play({ startAt: 4 }))
      advance(4.1)
      expect(heard(['chord']).map((e) => [e[0], e[2]])).toEqual([
        [0.08, F_MAJ],
        [2.08, CMAJ],
        [4.08, F_MAJ],
      ])
      expect(view.history.playing).toEqual([null, 1, 0, 1])
    })

    it('starts at the chord that holds the beat when it falls inside one, and at the first with none', () => {
      const view = mount(twoChords())
      act(() => view.hook().play({ startAt: 5 }))
      advance(0.5)
      expect(view.history.playing).toEqual([null, 1])
      act(() => view.hook().stop())
      view.resetHistory()
      act(() => view.hook().play())
      advance(0.5)
      expect(view.history.playing).toEqual([null, 0])
    })

    it('strikes the note the chord before would have tied into, since that chord never rang', () => {
      const tied = [[bassNote(0, 1, 36), bassNote(3.5, 0.5, 41, { hold: 2 })], [bassNote(0, 1.5, 41, { tied: true })]]
      const view = mount(twoChords({ withBass: true, bass: tied }))
      act(() => view.hook().play({ startAt: 4 }))
      advance(0.5)
      expect(heard(['bass']).map((e) => e[2])).toEqual([41])
    })

    it('keeps the bars of the drums where they fall in the progression', () => {
      const three = { bpm: 120, withDrums: true, changes: 'longShort', chords: [...chords, chords[0]] }
      const whole = mount(inputs(three))
      act(() => whole.hook().play())
      advance(2.5)
      const full = heard(['drum']).map((e) => round((e[0] as number) - 0.08))
      act(() => whole.hook().stop())
      played.length = 0
      const later = mount(inputs(three))
      act(() => later.hook().play({ startAt: 6 }))
      advance(2.5)
      const part = heard(['drum']).map((e) => round((e[0] as number) - 2.58))
      expect(later.history.playing.slice(0, 2)).toEqual([null, 1])
      expect(part.slice(0, 5)).toEqual(
        full
          .filter((t) => t >= 3)
          .map((t) => round(t - 3))
          .slice(0, 5),
      )
    })
  })

  describe('pause', () => {
    it('reports the paused state, keeps the chord and the position, and tells nothing was stopped', () => {
      const view = mount(twoChords({ loop: true }))
      act(() => view.hook().play())
      advance(2.5)
      expect(view.hook().paused).toBe(false)
      const beat = view.hook().position()
      act(() => view.hook().pause())
      expect(view.hook().paused).toBe(true)
      expect(view.hook().isPaused()).toBe(true)
      expect(view.hook().playing).toBe(1)
      expect(view.hook().running()).toBe(false)
      advance(5)
      expect(view.hook().position()).toBe(beat)
      expect(view.hook().playing).toBe(1)
      expect(view.history.playing.at(-1)).toBe(1)
    })

    it('resumes from the paused beat and reports the chord, without passing through stopped', () => {
      const view = mount(twoChords({ loop: true }))
      act(() => view.hook().play())
      advance(2.5)
      act(() => view.hook().pause())
      view.resetHistory()
      played.length = 0
      advance(1)
      act(() => view.hook().resume())
      advance(0.5)
      expect(view.hook().paused).toBe(false)
      expect(view.hook().running()).toBe(true)
      expect(view.history.playing).toEqual([1])
      expect(heard(['chord']).map((e) => e[2])[0]).toEqual(F_MAJ)
    })

    it('goes back to stopped on stop', () => {
      const view = mount(twoChords({ loop: true }))
      act(() => view.hook().play())
      advance(1)
      act(() => view.hook().pause())
      act(() => view.hook().stop())
      expect(view.hook().paused).toBe(false)
      expect(view.hook().playing).toBeNull()
      expect(view.hook().position()).toBeNull()
    })

    it('goes back to stopped when the hook unmounts', () => {
      const view = mount(twoChords({ loop: true }))
      act(() => view.hook().play())
      advance(1)
      act(() => view.hook().pause())
      cleanup()
      played.length = 0
      advance(3)
      expect(played).toEqual([])
    })
  })

  it('stops everything and clears pending callbacks', () => {
    const onImprovNote = vi.fn()
    const view = mount(twoChords({ loop: true, onImprovNote }))
    act(() => view.hook().play())
    advance(1)
    vi.mocked(onImprovNote).mockClear()
    played.length = 0
    sink.stopAll.mockClear()
    view.resetHistory()
    act(() => view.hook().stop())
    expect(sink.stopAll).toHaveBeenCalledTimes(1)
    expect(played).toEqual([])
    expect(onImprovNote).toHaveBeenCalledWith(null)
    expect(view.history.playing).toEqual([null])
    expect(view.hook().running()).toBe(false)
    expect(view.hook().position()).toBeNull()
    advance(3)
    expect(heard()).toEqual([])
    expect(view.history.playing).toEqual([null])
  })

  describe('improv layer', () => {
    const setup = (overrides: Partial<PlaybackInputs> = {}, rhythm: ImprovRhythm = IMPROV_RHYTHMS.quarters) => {
      const next = vi.fn<NextNote>((_chord, step) => ({ note: { midi: 60 + step }, dir: 1 as const }))
      const onImprovNote = vi.fn()
      const onMainEnd = vi.fn()
      const layer: ImprovLayer = { sound: 'lead', rhythm, next }
      const view = mount(
        twoChords({ improvOn: true, improvLayer: { current: layer }, onImprovNote, onMainEnd, ...overrides }),
      )
      return { view, next, onImprovNote, onMainEnd, layer }
    }

    it('plays one note per onset, walking the chords and resetting the step on each change', () => {
      const { view, next, onImprovNote, onMainEnd } = setup()
      act(() => view.hook().play())
      advance(5)
      expect(heard(['melody'])).toEqual(
        [0.08, 0.58, 1.08, 1.58, 2.08, 2.58, 3.08, 3.58, 4.08, 4.58, 5.08].map((at, k) => [
          at,
          'melody',
          60 + (k % 4),
          0.46,
          1,
        ]),
      )
      expect(next.mock.calls.map(([chord, step, , , strong]) => [chord, step, strong])).toEqual([
        [0, 0, true],
        [0, 1, false],
        [0, 2, true],
        [0, 3, false],
        [1, 0, true],
        [1, 1, false],
        [1, 2, true],
        [1, 3, false],
        [0, 0, true],
        [0, 1, false],
        [0, 2, true],
      ])
      expect(onImprovNote.mock.calls.map(([n]) => n?.midi ?? null)).toEqual([
        null,
        60,
        61,
        62,
        63,
        60,
        61,
        62,
        63,
        60,
        61,
      ])
      expect(onMainEnd).toHaveBeenCalledTimes(1)
    })

    it('keeps running past the progression and ends the main part at the last bar line', () => {
      const { view, onMainEnd } = setup({ withDrums: true })
      act(() => view.hook().play())
      advance(4)
      expect(onMainEnd).not.toHaveBeenCalled()
      advance(0.1)
      expect(onMainEnd).toHaveBeenCalledTimes(1)
      expect(view.history.playing).toEqual([null, 0, 1, 0])
      expect(view.hook().running()).toBe(true)
      expect(heard(['chord']).map((e) => e[0])).toEqual([0.08, 2.08])
    })

    it('plays the improv alone when the main part is off', () => {
      const { view } = setup({ mainOn: false, withDrums: true })
      act(() => view.hook().play())
      advance(2.5)
      expect(heard(['chord', 'bass', 'drum'])).toEqual([])
      expect(heard(['melody']).map((e) => e[0])).toEqual([0.08, 0.58, 1.08, 1.58, 2.08, 2.58])
      expect(view.history.playing).toEqual([null, 0, 1])
    })

    it('accents on-beat onsets and softens off-beat ones, lasting until the next onset', () => {
      const { view } = setup({}, { name: 'test', onsets: [0, 1.5, 2, 3.5] })
      act(() => view.hook().play())
      advance(1.6)
      expect(
        played.filter((p) => p.name === 'melody').map((p) => [p.at, round(p.args[1] as number), p.args[4]]),
      ).toEqual([
        [0.08, round(1.5 * 0.5 * 0.92), 1],
        [0.83, round(0.5 * 0.5 * 0.92), 0.8],
        [1.08, round(1.5 * 0.5 * 0.92), 1],
        [1.83, round(0.5 * 0.5 * 0.92), 0.8],
      ])
    })

    it('resumes the main part after resumeMain', () => {
      const { view } = setup()
      act(() => view.hook().play())
      advance(4.2)
      act(() => view.hook().resumeMain())
      advance(2)
      expect(heard(['chord']).map((e) => [e[0], e[2]])).toEqual([
        [0.08, CMAJ],
        [2.08, F_MAJ],
        [6.08, F_MAJ],
      ])
    })
  })

  describe('song mode', () => {
    const segments = (): Segment[] => [
      { partId: 'a', inputs: twoChords(), repeat: 1 },
      { partId: 'b', inputs: twoChords({ voicingFor: () => ({ midi: F_MAJ }) }), repeat: 1 },
    ]

    it('plays the segments back to back and exposes the segment and the position', () => {
      const onEnd = vi.fn()
      const view = mount(twoChords({ onEnd }))
      act(() => view.hook().playSong(segments, false))
      advance(5)
      expect(heard(['chord']).map((e) => [e[0], e[2]])).toEqual([
        [0.08, CMAJ],
        [2.08, F_MAJ],
        [4.08, F_MAJ],
      ])
      expect(view.history.segment).toEqual([null, { partId: 'a', rep: 0 }, { partId: 'b', rep: 0 }])
      expect(view.hook().songPosition()).toMatchObject({ partId: 'b', rep: 0, chordIndex: 0 })
      advance(4)
      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(view.history.segment.at(-1)).toBeNull()
    })

    it('keeps the editor play untouched and reports no song position', () => {
      const view = mount(twoChords())
      act(() => view.hook().play())
      advance(1)
      expect(view.hook().songPosition()).toBeNull()
      expect(view.hook().segment).toBeNull()
    })
  })
})
