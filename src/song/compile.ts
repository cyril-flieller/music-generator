import type { PlaybackInputs, Segment } from '../audio/transport'
import { resolveScene } from './resolve'
import type { Scene, Song } from './types'

// A part is resolved once for a scene object and a tempo. Nothing else of the song reaches the playback inputs, so a
// mixer edit, a rename or a change to another part gives back the very same inputs.
export function createSongCompiler() {
  const resolved = new WeakMap<Scene, { bpm: number; inputs: PlaybackInputs }>()
  return (song: Song): Segment[] =>
    song.parts.flatMap((part) => {
      const scene = song.scenes[part.sceneId]
      if (!scene) return []
      let hit = resolved.get(scene)
      if (hit?.bpm !== song.bpm) {
        hit = { bpm: song.bpm, inputs: resolveScene(scene, song) }
        resolved.set(scene, hit)
      }
      return [{ partId: part.id, inputs: hit.inputs, repeat: part.repeat }]
    })
}

export const sameSegments = (a: Segment[], b: Segment[]) =>
  a.length === b.length &&
  a.every((s, i) => s.partId === b[i].partId && s.repeat === b[i].repeat && s.inputs === b[i].inputs)
