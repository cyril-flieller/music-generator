import { describe, expect, it } from 'vitest'
import { counter, pianoRoll, songWith } from './fixtures'
import { cloneScene } from './scene'
import { parseSong, serializeSong } from './serialization'
import type { Song } from './types'
import { validateDraft } from './validate'

const withTrack = (patch: object): Song => {
  const song = songWith([[1]])
  const scene = song.scenes[song.parts[0].sceneId]
  scene.tracks = [{ ...pianoRoll(1), ...patch }]
  return song
}

const firstTrack = (json: string) => {
  const result = parseSong(json)
  if (!result.ok) throw new Error(result.error)
  return Object.values(result.song.scenes)[0].tracks[0]
}

describe('the grid of a track', () => {
  it('is kept by a save and a load, for each grid the roll offers', () => {
    for (const grid of [1, 0.5, 0.125]) expect(firstTrack(serializeSong(withTrack({ grid }))).grid).toBe(grid)
  })

  it('is absent for a track on the default sixteenth, written or not', () => {
    expect('grid' in firstTrack(serializeSong(withTrack({})))).toBe(false)
    expect('grid' in firstTrack(serializeSong(withTrack({ grid: 0.25 })))).toBe(false)
  })

  it('is dropped when it is not one of the grids', () => {
    for (const grid of [0, 2, 0.3, -0.25, '0.5', '1/8', null, true])
      expect('grid' in firstTrack(serializeSong(withTrack({ grid }))), String(grid)).toBe(false)
  })

  it('is kept by a stored draft and by a duplicate of the scene', () => {
    const song = withTrack({ grid: 0.5 })
    const scene = song.scenes[song.parts[0].sceneId]
    const result = validateDraft(JSON.parse(JSON.stringify({ scene, partId: null, mix: song.mix })))
    expect(result.ok && result.scene.tracks[0].grid).toBe(0.5)
    expect(cloneScene(scene, song, counter('copy')).scene.tracks[0].grid).toBe(0.5)
  })
})
