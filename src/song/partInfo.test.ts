import { describe, expect, it } from 'vitest'
import { counter, songWith } from './fixtures'
import { partInfos } from './partInfo'
import { sceneBeats } from './scene'

describe('partInfos', () => {
  it('describes each part in order', () => {
    const song = songWith([[1], []], counter('s'))
    song.parts[1] = { ...song.parts[1], repeat: 3, name: 'Chorus' }
    const [first, second] = partInfos(song)
    const beats = sceneBeats(song.scenes[song.parts[0].sceneId])
    expect(first).toMatchObject({ id: song.parts[0].id, name: 'Part 1', repeat: 1, beats, bars: Math.ceil(beats / 4) })
    expect(second).toMatchObject({ name: 'Chorus', repeat: 3, totalBeats: beats * 3 })
  })

  it('gives the own tempo of a part, null when it follows the song', () => {
    const song = songWith([[], []], counter('s'))
    song.parts[1] = { ...song.parts[1], bpm: 140 }
    expect(partInfos(song).map((p) => p.bpm)).toEqual([null, 140])
  })

  it('counts the bars in the meter of the scene', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    scene.chords.slots = scene.chords.slots.slice(0, 2)
    expect(partInfos(song)[0]).toMatchObject({ beats: 8, bars: 2 })
    song.scenes[scene.id] = { ...scene, meter: '3/4' }
    expect(partInfos(song)[0]).toMatchObject({ beats: 6, bars: 2 })
  })

  it('gives the length of each chord and of a bar, in the meter of the scene', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    scene.chords.slots = scene.chords.slots.slice(0, 2)
    expect(partInfos(song)[0]).toMatchObject({ lengths: [4, 4], bar: 4 })
    scene.chords.changes = 'half'
    expect(partInfos(song)[0]).toMatchObject({ lengths: [2, 2], bar: 4 })
    song.scenes[scene.id] = { ...scene, meter: '3/4', chords: { ...scene.chords, changes: 'bar' } }
    expect(partInfos(song)[0]).toMatchObject({ lengths: [3, 3], bar: 3 })
  })

  it('lists the modules present, never the chords', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    expect(partInfos(song)[0].modules).toEqual(['bass', 'drums', 'melody'])
    song.scenes[scene.id] = { ...scene, drums: null, melody: null }
    expect(partInfos(song)[0].modules).toEqual(['bass'])
  })

  it('lists the tracks of the scene with their names', () => {
    const song = songWith([[3, 5], []], counter('s'))
    const [first, second] = partInfos(song)
    expect(first.tracks.map((t) => t.id)).toEqual([3, 5])
    expect(first.tracks.every((t) => t.name.length > 0)).toBe(true)
    expect(second.tracks).toEqual([])
  })

  it('gives one roman numeral per chord', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    const { chords } = partInfos(song)[0]
    expect(chords).toHaveLength(scene.chords.slots.length)
    expect(chords.every((c) => c.symbol.length > 0 && c.roman.length > 0)).toBe(true)
    expect(chords.map((c) => c.degree)).toEqual(scene.chords.slots.map((s) => s.degree))
  })

  it('survives a part whose scene is missing', () => {
    const song = songWith([[]], counter('s'))
    song.scenes = {}
    expect(partInfos(song)[0]).toMatchObject({ bars: 0, beats: 0, modules: [], chords: [] })
  })

  it('is empty for a song without parts', () => {
    expect(partInfos({ parts: [], scenes: {} })).toEqual([])
  })
})
