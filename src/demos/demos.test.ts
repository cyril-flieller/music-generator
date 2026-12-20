import { describe, expect, it } from 'vitest'
import { trackBus } from '../audio/fx'
import { deriveScene } from '../song/derive'
import { sceneBeats } from '../song/scene'
import { parseSong, serializeSong } from '../song/serialization'
import { STEPS_PER_BEAT } from '../theory/melody'
import { RHYTHMS } from '../theory/bass'
import { CHANGE_PATTERNS, CHORD_RHYTHMS } from '../theory/comping'
import { DRUM_PATTERNS } from '../theory/drums'
import { fitsMeter } from '../theory/time'
import { at, doubleTime, line } from './build'
import { DEMOS } from './index'
import { risingSun } from './risingSun'

describe('line', () => {
  it('reads pitches, lengths and rests', () => {
    expect(line('C4:4 r:2 F#4:2 Bb3:1 E#4:1 B#3:1')).toEqual([
      { step: 0, length: 4, midi: 60 },
      { step: 6, length: 2, midi: 66 },
      { step: 8, length: 1, midi: 58 },
      { step: 9, length: 1, midi: 65 },
      { step: 10, length: 1, midi: 60 },
    ])
  })

  it('rejects a bad token', () => {
    expect(() => line('C4')).toThrow('Bad note length')
    expect(() => line('H4:2')).toThrow('Bad pitch')
  })

  it('moves and speeds up a line', () => {
    expect(at(line('C4:4'), 8)).toEqual([{ step: 8, length: 4, midi: 60 }])
    expect(doubleTime(line('r:4 C4:2'))).toEqual([{ step: 2, length: 1, midi: 60 }])
    expect(() => doubleTime(line('C4:1'))).toThrow('Odd step')
  })
})

describe.each(DEMOS)('$name', (demo) => {
  const song = demo.build()

  it('survives an export and an import unchanged', () => {
    expect(parseSong(serializeSong(song))).toEqual({ ok: true, song })
  })

  it('keeps every note inside its scene', () => {
    for (const scene of Object.values(song.scenes)) {
      const steps = sceneBeats(scene) * STEPS_PER_BEAT
      for (const track of scene.tracks) {
        expect(track.notes.length).toBeGreaterThan(0)
        for (const n of track.notes) expect(n.step + n.length).toBeLessThanOrEqual(steps)
      }
    }
  })

  it('derives every scene', () => {
    for (const scene of Object.values(song.scenes)) {
      const derived = deriveScene(scene)
      expect(derived.chords).toHaveLength(scene.chords.slots.length)
      if (scene.bass) expect(derived.bass.flat().length).toBeGreaterThan(0)
    }
  })

  it('only uses rhythms and patterns that fit the meter of each scene', () => {
    for (const { meter, chords, bass, drums } of Object.values(song.scenes)) {
      expect(fitsMeter(CHORD_RHYTHMS[chords.rhythm], meter)).toBe(true)
      expect(fitsMeter(CHANGE_PATTERNS[chords.changes], meter)).toBe(true)
      if (bass) expect(fitsMeter(RHYTHMS[bass.rhythm], meter)).toBe(true)
      if (drums) expect(fitsMeter(DRUM_PATTERNS[drums.pattern], meter)).toBe(true)
    }
  })

  it('gives each part a scene and each track a channel', () => {
    expect(song.parts.length).toBeGreaterThan(1)
    const ids = Object.values(song.scenes).flatMap((s) => s.tracks.map((t) => t.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(song.nextTrackId).toBe(Math.max(...ids) + 1)
    for (const id of ids) expect(song.mix.channels[trackBus(id)]).toBeDefined()
  })
})

describe('House of the Rising Sun', () => {
  it('plays D and E major in A minor', () => {
    const scene = Object.values(risingSun().scenes)[1]
    const { chords } = deriveScene(scene)
    expect(chords.map((c) => c.symbol).slice(0, 8)).toEqual(['Am', 'C', 'D', 'F', 'Am', 'C', 'E', 'E'])
  })
})
