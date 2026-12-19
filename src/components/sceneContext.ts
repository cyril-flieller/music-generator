import { createContext, useContext } from 'react'
import type { DerivedScene } from '../song/derive'
import type { Chord } from '../theory/chords'
import type { ChordSpan } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import type { Position } from '../types'

export type View = 'piano' | 'guitar' | 'both'

// What every module of the open scene reads: the progression, how it is laid out in time, how it is shown,
// and where the playhead is.
export interface SceneContext {
  chords: Chord[]
  scale: SpelledNote[]
  chordLengths: number[]
  chordSpans: ChordSpan[]
  derived: DerivedScene
  view: View
  showTab: boolean
  showRhythm: boolean
  // The chord under the playhead, whichever layer plays.
  playing: number | null
  // The same, only while the progression itself plays and not just the improv layer.
  mainPlaying: number | null
  position: Position
}

export const SceneContext = createContext<SceneContext | null>(null)

export function useScene(): SceneContext {
  const scene = useContext(SceneContext)
  if (!scene) throw new Error('useScene needs a SceneContext above it')
  return scene
}
