import { BEATS_PER_BAR } from '../theory/time'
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
  roman: string[]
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
      bars: Math.ceil(beats / BEATS_PER_BAR),
      beats,
      totalBeats: beats * part.repeat,
      modules: scene ? MODULES.filter((m) => scene[m] !== null) : [],
      roman: scene ? sceneChords(scene.chords).map((c) => c.roman) : [],
    }
  })
}
