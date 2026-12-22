// @vitest-environment jsdom
import { act as rtlAct, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResolvedScene } from '../song/resolve'
import { counter, songWith } from '../song/fixtures'
import { CMAJ, advance as advanceClock, chords, inputs, played, resetPlayback, round } from '../test/playback'
import { timelineOf } from '../theory/timeline'
import { useChordSelection } from './useChordSelection'
import { useScenePlayback } from './useScenePlayback'

const setTempo = vi.hoisted(() => vi.fn())

vi.mock('../audio', async () => {
  const h = await import('../test/playback')
  return {
    LATENCY: h.sink.latency,
    audioTime: () => h.clock.ms / 1000,
    resumeAudio: async () => true,
    setSongBanks: async () => {},
    banksReady: async () => {},
    setTempo,
    trackBus: h.sink.trackBus,
    stopAll: h.sink.stopAll,
    sendDrone: h.sink.drone,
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

const F_MAJ = [53, 57, 60]
const four = [...chords, ...chords]
const resolved = {
  ...inputs({
    bpm: 120,
    chords: four,
    bass: [[], [], [], []],
    voicingFor: (i) => ({ midi: i % 2 === 0 ? CMAJ : F_MAJ }),
  }),
  chordRhythms: four.map(() => 'sustain'),
  changes: 'bar',
} as ResolvedScene
const song = songWith([[], []], counter())

// What App does: the scene holds the selection, and the chord's start beat goes to the playback.
const mount = (page: 'scene' | 'song' = 'scene', tempo = song.bpm) =>
  renderHook(() => {
    const [selected, select] = useChordSelection(four.length)
    const startAt = selected === null ? 0 : timelineOf(four.length).starts[selected]
    return { select, playback: useScenePlayback({ resolved, song, tempo, page, startAt }) }
  })

const firstChords = () => played.filter((p) => p.name === 'chord').map((p) => [round(p.at - 0.08), p.args[0]] as const)

describe('Play from the selected chord', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetPlayback()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('sets the tempo of the effects to the one of the scene', () => {
    const view = mount('scene', 115)
    expect(setTempo).toHaveBeenLastCalledWith(115)
    view.unmount()
  })

  it('starts at chord 0 when nothing is selected', async () => {
    const view = mount()
    await rtlAct(() => view.result.current.playback.play())
    advance(0.5)
    expect(view.result.current.playback.transport.playing).toBe(0)
    expect(firstChords()[0]).toEqual([0, CMAJ])
  })

  it('starts at the start beat of the selected chord, then loops over the whole progression', async () => {
    const view = mount()
    act(() => view.result.current.select(3))
    await rtlAct(() => view.result.current.playback.play())
    advance(2.2)
    expect(firstChords()).toEqual([
      [0, F_MAJ],
      [2, CMAJ],
    ])
    expect(view.result.current.playback.transport.playing).toBe(0)
  })

  it('plays the melody alone from the selected chord too', async () => {
    const view = mount()
    act(() => view.result.current.select(2))
    await rtlAct(() => view.result.current.playback.toggleImprov(true))
    expect(view.result.current.playback.transport.running()).toBe(true)
    advance(0.5)
    expect(view.result.current.playback.transport.playing).toBe(2)
  })

  it('goes back to chord 0 once the selection is cleared', async () => {
    const view = mount()
    act(() => view.result.current.select(3))
    act(() => view.result.current.select(null))
    await rtlAct(() => view.result.current.playback.play())
    advance(0.5)
    expect(view.result.current.playback.transport.playing).toBe(0)
  })

  it('is ignored by the song, which plays its parts from their own start', async () => {
    const view = mount('song')
    act(() => view.result.current.select(3))
    await rtlAct(() => view.result.current.playback.play())
    advance(0.5)
    expect(view.result.current.playback.songOn).toBe(true)
    expect(view.result.current.playback.transport.segment?.partId).toBe(song.parts[0].id)
    expect(view.result.current.playback.transport.playing).toBe(0)
  })
})

describe('Pause and play', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetPlayback()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const playing = async (view: ReturnType<typeof mount>) => {
    await rtlAct(() => view.result.current.playback.play())
    advance(1)
  }
  const now = (view: ReturnType<typeof mount>) => view.result.current.playback

  it('plays again from the paused beat, not from the selected chord', async () => {
    const view = mount()
    act(() => view.result.current.select(2))
    await playing(view)
    const beat = now(view).transport.position()
    expect(beat).toBeGreaterThan(8)
    act(() => now(view).pause())
    expect(now(view).transport.paused).toBe(true)
    expect(now(view).mainOn).toBe(true)
    played.length = 0
    advance(2)
    await rtlAct(() => now(view).play())
    expect(now(view).transport.paused).toBe(false)
    expect(now(view).transport.position()).toBe(beat)
    advance(0.5)
    expect(now(view).transport.playing).toBe(2)
    expect(firstChords()[0][1]).toEqual(CMAJ)
  })

  it('resumes on the song page, in the part it was in', async () => {
    const view = mount('song')
    await playing(view)
    act(() => now(view).pause())
    const at = now(view).transport.songPosition()
    expect(at?.partId).toBe(song.parts[0].id)
    await rtlAct(() => now(view).play())
    expect(now(view).songOn).toBe(true)
    expect(now(view).transport.songPosition()).toEqual(at)
  })

  it('goes back to stopped on stop, so the next play starts over', async () => {
    const view = mount()
    await playing(view)
    act(() => now(view).pause())
    act(() => now(view).stop())
    expect(now(view).transport.paused).toBe(false)
    expect(now(view).mainOn).toBe(false)
    played.length = 0
    await rtlAct(() => now(view).play())
    advance(0.2)
    expect(now(view).transport.playing).toBe(0)
    expect(now(view).transport.position()).toBeCloseTo(0.1, 0)
  })

  it('does not start the melody on its own over a paused scene when the layer is switched on', async () => {
    const view = mount()
    await playing(view)
    act(() => now(view).pause())
    played.length = 0
    await rtlAct(() => now(view).toggleImprov(true))
    expect(now(view).transport.paused).toBe(true)
    expect(now(view).transport.running()).toBe(false)
    expect(played).toEqual([])
    expect(now(view).improvOn).toBe(true)
  })
})
