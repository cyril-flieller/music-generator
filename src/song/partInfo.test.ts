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

  it('lists the modules present, never the chords', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    expect(partInfos(song)[0].modules).toEqual(['bass', 'drums', 'melody'])
    song.scenes[scene.id] = { ...scene, drums: null, melody: null }
    expect(partInfos(song)[0].modules).toEqual(['bass'])
  })

  it('gives one roman numeral per chord', () => {
    const song = songWith([[]], counter('s'))
    const scene = song.scenes[song.parts[0].sceneId]
    const { roman } = partInfos(song)[0]
    expect(roman).toHaveLength(scene.chords.slots.length)
    expect(roman.every((r) => r.length > 0)).toBe(true)
  })

  it('survives a part whose scene is missing', () => {
    const song = songWith([[]], counter('s'))
    song.scenes = {}
    expect(partInfos(song)[0]).toMatchObject({ bars: 0, beats: 0, modules: [], roman: [] })
  })

  it('is empty for a song without parts', () => {
    expect(partInfos({ parts: [], scenes: {} })).toEqual([])
  })
})
