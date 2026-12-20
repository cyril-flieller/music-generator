import { barBeats } from '../theory/time'
import { sceneChords } from './derive'
import { sceneBeats } from './scene'
import { MODULES, type ModuleId, type PartId, type SceneId, type Song } from './types'

export interface PartInfo {
  id: PartId
  sceneId: SceneId
  name: string
  repeat: number
  bars: number
  beats: number
  totalBeats: number
  modules: ModuleId[]
  tracks: { id: number; name: string }[]
  chords: { symbol: string; roman: string; degree: number }[]
}

// Chords are always on. beats is one pass of the scene, totalBeats counts the repeats.
export function partInfos(song: Pick<Song, 'parts' | 'scenes'>): PartInfo[] {
  return song.parts.map((part) => {
    const scene = song.scenes[part.sceneId]
    const beats = scene ? sceneBeats(scene) : 0
    return {
      id: part.id,
      sceneId: part.sceneId,
      name: part.name,
      repeat: part.repeat,
      bars: Math.ceil(beats / barBeats(scene?.meter)),
      beats,
      totalBeats: beats * part.repeat,
      modules: scene ? MODULES.filter((m) => scene[m] !== null) : [],
      tracks: scene ? scene.tracks.map((t) => ({ id: t.id, name: t.name })) : [],
      chords: scene
        ? sceneChords(scene.chords).map((c) => ({ symbol: c.symbol, roman: c.roman, degree: c.degree }))
        : [],
    }
  })
}
