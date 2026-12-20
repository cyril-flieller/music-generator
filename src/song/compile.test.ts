import { describe, expect, it } from 'vitest'
import { createSongCompiler, sameSegments } from './compile'
import { deriveScene } from './derive'
import { counter, songWith } from './fixtures'
import { resolveScene } from './resolve'
import type { Song } from './types'

const compileSong = (song: Song) => createSongCompiler()(song)

describe('compileSong', () => {
  it('resolves one segment per part with its repeat', () => {
    const song = songWith([[], [1]], counter())
    song.parts[1] = { ...song.parts[1], repeat: 3 }
    const segments = compileSong(song)
    expect(segments.map((s) => [s.partId, s.repeat])).toEqual([
      [song.parts[0].id, 1],
      [song.parts[1].id, 3],
    ])
    const scene = song.scenes[song.parts[1].sceneId]
    expect(segments[1].inputs.chords).toEqual(resolveScene(scene, song.bpm).chords)
    expect(segments[1].inputs.bpm).toBe(song.bpm)
  })

  it('plays the piano voicing of every part, whatever its guitar setup', () => {
    const song = songWith([[], []], counter())
    const [a, b] = song.parts.map((p) => song.scenes[p.sceneId])
    song.scenes[b.id] = {
      ...b,
      chords: {
        ...b.chords,
        tuningId: 'dropD',
        shapeChoices: { 0: { key: `dropD:${resolveScene(b, song.bpm).chords[0].symbol}`, index: 1 } },
      },
    }
    const [first, second] = compileSong(song).map((s) => s.inputs)
    const voiced = (inputs: typeof first) => inputs.chords.map((_, i) => inputs.voicingFor(i))
    expect(voiced(second)).toEqual(voiced(first))
    expect(voiced(first).map((v) => v.midi)).toEqual(deriveScene(a).piano)
  })

  it('plays every module of a part and has no scene mute to skip it', () => {
    const song = songWith([[]], counter())
    const { inputs } = compileSong(song)[0]
    expect(inputs.withBass).toBe(true)
    expect(inputs.withDrums).toBe(true)
  })

  it('skips parts whose scene is missing', () => {
    const song = songWith([[], []], counter())
    delete song.scenes[song.parts[0].sceneId]
    expect(compileSong(song).map((s) => s.partId)).toEqual([song.parts[1].id])
  })

  it('compiles an empty song to no segments', () => {
    expect(compileSong({ ...songWith([]), parts: [] })).toEqual([])
  })

  describe('across calls', () => {
    const edited = (song: Song, index: number): Song => {
      const part = song.parts[index]
      const scene = song.scenes[part.sceneId]
      return {
        ...song,
        scenes: { ...song.scenes, [scene.id]: { ...scene, chords: { ...scene.chords, changes: 'half' } } },
      }
    }

    it('does not resolve an unchanged part again', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const again = compile({ ...song, parts: [...song.parts] })
      expect(again[0].inputs).toBe(first[0].inputs)
      expect(again[1].inputs).toBe(first[1].inputs)
      expect(sameSegments(first, again)).toBe(true)
    })

    it('resolves only the part whose scene changed, so an edit lands at its next boundary', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const next = compile(edited(song, 1))
      expect(next[0].inputs).toBe(first[0].inputs)
      expect(next[1].inputs).not.toBe(first[1].inputs)
      expect(next[1].inputs.changes).toBe('half')
      expect(sameSegments(first, next)).toBe(false)
    })

    it('does not resolve again for a mixer edit', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const louder = { ...song, mix: { ...song.mix, master: song.mix.master / 2 } }
      expect(sameSegments(first, compile(louder))).toBe(true)
    })

    it('resolves every part again when the tempo changes', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const faster = compile({ ...song, bpm: song.bpm + 10 })
      expect(faster.map((s) => s.inputs.bpm)).toEqual([song.bpm + 10, song.bpm + 10])
      expect(faster[0].inputs).not.toBe(first[0].inputs)
    })

    it('resolves a part at its own tempo and leaves the others at the song tempo', () => {
      const song = songWith([[], []], counter())
      const parts = song.parts.map((p, i) => (i === 1 ? { ...p, bpm: 140 } : p))
      const segments = createSongCompiler()({ ...song, parts })
      expect(segments.map((s) => s.inputs.bpm)).toEqual([song.bpm, 140])
    })

    it('keeps the inputs of a scene shared by parts at two tempos, call after call', () => {
      const song = songWith([[]], counter())
      const shared = song.parts[0]
      const parts = [shared, { ...shared, id: 'fast', bpm: song.bpm + 40 }, { ...shared, id: 'again' }]
      const compile = createSongCompiler()
      const first = compile({ ...song, parts })
      expect(first.map((s) => s.inputs.bpm)).toEqual([song.bpm, song.bpm + 40, song.bpm])
      expect(first[0].inputs).toBe(first[2].inputs)
      expect(first[0].inputs).not.toBe(first[1].inputs)
      const again = compile({ ...song, parts: [...parts] })
      expect(sameSegments(first, again)).toBe(true)
      expect(again[1].inputs).toBe(first[1].inputs)
    })

    it('resolves again only the part whose tempo changed', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const parts = song.parts.map((p, i) => (i === 1 ? { ...p, bpm: 100 } : p))
      const next = compile({ ...song, parts })
      expect(next[0].inputs).toBe(first[0].inputs)
      expect(next[1].inputs).not.toBe(first[1].inputs)
      expect(sameSegments(first, next)).toBe(false)
      const back = compile(song)
      expect(back[1].inputs).toBe(first[1].inputs)
    })

    it('does not resolve a part with its own tempo again when the song tempo changes', () => {
      const song = songWith([[], []], counter())
      const parts = song.parts.map((p, i) => (i === 1 ? { ...p, bpm: 100 } : p))
      const compile = createSongCompiler()
      const first = compile({ ...song, parts })
      const faster = compile({ ...song, parts, bpm: song.bpm + 10 })
      expect(faster[1].inputs).toBe(first[1].inputs)
      expect(faster[0].inputs).not.toBe(first[0].inputs)
    })

    it('tells a changed repeat from an unchanged one', () => {
      const song = songWith([[], []], counter())
      const compile = createSongCompiler()
      const first = compile(song)
      const parts = song.parts.map((p, i) => (i === 0 ? { ...p, repeat: 2 } : p))
      expect(sameSegments(first, compile({ ...song, parts }))).toBe(false)
    })
  })
})
