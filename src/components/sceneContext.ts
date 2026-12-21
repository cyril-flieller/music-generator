import { createContext, useCallback, useContext } from 'react'
import type { DerivedScene } from '../song/derive'
import type { Chord } from '../theory/chords'
import type { ChordSpan } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import type { Meter } from '../theory/time'
import type { Position } from '../types'

export type View = 'piano' | 'guitar' | 'both'

// What every module of the open scene reads: the progression, how it is laid out in time, how it is shown,
// and where the playhead is.
export interface SceneContext {
  chords: Chord[]
  scale: SpelledNote[]
  chordLengths: number[]
  chordSpans: ChordSpan[]
  meter: Meter
  // The length of a bar in beats.
  bar: number
  // The length of a felt beat in beats.
  pulse: number
  derived: DerivedScene
  view: View
  showTab: boolean
  showRhythm: boolean
  // The chord under the playhead, whichever layer plays.
  playing: number | null
  // The same, only while the progression itself plays and not just the improv layer.
  mainPlaying: number | null
  // The playback is paused: the chord under the playhead is the one it stopped at.
  paused?: boolean
  position: Position
  // The chord picked in the Chords module: the others show it while nothing plays, and Play starts there.
  selected: number | null
  // The chord every module marks: the one that sounds or, while nothing plays, the selected one.
  active: number | null
  onSelect: (index: number | null) => void
}

export const SceneContext = createContext<SceneContext | null>(null)

// The one way to pick a chord from any module: it selects it, and clears the selection when it already is the one.
export function useToggleSelect(): (index: number) => void {
  const { selected, onSelect } = useScene()
  return useCallback((index) => onSelect(selected === index ? null : index), [selected, onSelect])
}

export function useScene(): SceneContext {
  const scene = useContext(SceneContext)
  if (!scene) throw new Error('useScene needs a SceneContext above it')
  return scene
}
