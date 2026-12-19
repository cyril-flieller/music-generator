import { useMemo } from 'react'
import { sameNotes, shapeKeysOf, tuningOf } from '../song/voicing'
import { forcedOf } from '../voicing/choices'
import { findShapes, voiceGuitar } from '../voicing/guitar'
import { keyboardRange, pianoVoicings } from '../voicing/piano'
import type { SongEditor } from './useSongEditor'

export function useVoicings({ draft, derived, dispatch }: SongEditor) {
  const { tuningId, shapeChoices } = draft.chords
  const { chords, piano } = derived
  const tuning = tuningOf(tuningId)

  const pianoOptions = useMemo(() => chords.map(pianoVoicings), [chords])
  const pianoLabels = piano.map((notes, i) => pianoOptions[i].find((o) => sameNotes(o.notes, notes))?.label ?? '')
  const pianoRanges = useMemo(() => piano.map((v) => keyboardRange([v])), [piano])

  const shapeKeys = useMemo(() => shapeKeysOf(chords, tuningId), [chords, tuningId])
  const forcedShapes = useMemo(() => forcedOf(shapeChoices, shapeKeys), [shapeChoices, shapeKeys])
  const shapeOptions = useMemo(() => chords.map((c) => findShapes(c, tuning)), [chords, tuning])
  const shapes = useMemo(() => voiceGuitar(chords, forcedShapes, tuning), [chords, forcedShapes, tuning])

  return {
    tuningId,
    tuning,
    setTuningId: (id: string) => dispatch({ type: 'chords/tuning', tuningId: id }),
    piano,
    pianoLabels,
    pianoRanges,
    cyclePiano: (index: number, dir: 1 | -1) => dispatch({ type: 'chords/cyclePiano', index, dir }),
    shapes,
    shapeCounts: shapeOptions.map((o) => o.length),
    cycleShape: (index: number, dir: 1 | -1) => dispatch({ type: 'chords/cycleShape', index, dir }),
  }
}
