import { barBeats } from '../theory/time'
import { timelineOf } from '../theory/timeline'
import { sceneChords } from './derive'
import { sceneBeats } from './scene'
import { MODULES, type ModuleId, type PartId, type SceneId, type Song } from './types'

export interface PartInfo {
  id: PartId
  sceneId: SceneId
  name: string
  repeat: number
  // The tempo of the part itself, null when it plays at the tempo of the song.
  bpm: number | null
  bars: number
  beats: number
  totalBeats: number
  modules: ModuleId[]
  tracks: { id: number; name: string }[]
  chords: { symbol: string; roman: string; degree: number }[]
  // The length of each chord and of a bar, in beats.
  lengths: number[]
  bar: number
}

// Chords are always on. beats is one pass of the scene, totalBeats counts the repeats.
export function partInfos(song: Pick<Song, 'parts' | 'scenes'>): PartInfo[] {
  return song.parts.map((part) => {
    const scene = song.scenes[part.sceneId]
    const beats = scene ? sceneBeats(scene) : 0
    const timeline = scene && timelineOf(scene.chords.slots.length, scene.chords.changes, scene.meter)
    return {
      id: part.id,
      sceneId: part.sceneId,
      name: part.name,
      repeat: part.repeat,
      bpm: part.bpm ?? null,
      bars: Math.ceil(beats / barBeats(scene?.meter)),
      beats,
      totalBeats: beats * part.repeat,
      modules: scene ? MODULES.filter((m) => scene[m] !== null) : [],
      tracks: scene ? scene.tracks.map((t) => ({ id: t.id, name: t.name })) : [],
      chords: scene
        ? sceneChords(scene.chords).map((c) => ({ symbol: c.symbol, roman: c.roman, degree: c.degree }))
        : [],
      lengths: timeline?.lengths ?? [],
      bar: barBeats(scene?.meter),
    }
  })
}
