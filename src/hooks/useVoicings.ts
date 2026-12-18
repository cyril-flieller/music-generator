import { useMemo, useState } from 'react'
import type { Chord } from '../theory/chords'
import { mod } from '../theory/notes'
import { TUNINGS, findShapes, voiceGuitar } from '../voicing/guitar'
import { keyboardRange, pianoVoicings, voicePiano } from '../voicing/piano'

type Choices = Record<number, { key: string; index: number }>

const sameNotes = (a: readonly (number | null)[] | undefined, b: readonly (number | null)[]) =>
  a !== undefined && a.join() === b.join()

const forcedOf = (choices: Choices, keys: string[]) =>
  keys.map((key, i) => (choices[i]?.key === key ? choices[i].index : undefined))

export function useVoicings(chords: Chord[], tuningId: string) {
  const tuning = TUNINGS[tuningId].notes
  const [pianoChoices, setPianoChoices] = useState<Choices>({})
  const [shapeChoices, setShapeChoices] = useState<Choices>({})

  const pianoKeys = useMemo(() => chords.map((c) => c.symbol), [chords])
  const forcedPiano = useMemo(() => forcedOf(pianoChoices, pianoKeys), [pianoChoices, pianoKeys])
  const pianoOptions = useMemo(() => chords.map(pianoVoicings), [chords])
  const piano = useMemo(() => voicePiano(chords, forcedPiano), [chords, forcedPiano])
  const pianoLabels = piano.map((notes, i) => pianoOptions[i].find((o) => sameNotes(o.notes, notes))?.label ?? '')
  const pianoRanges = useMemo(() => piano.map((v) => keyboardRange([v])), [piano])

  const shapeKeys = useMemo(() => chords.map((c) => `${tuningId}:${c.symbol}`), [chords, tuningId])
  const forcedShapes = useMemo(() => forcedOf(shapeChoices, shapeKeys), [shapeChoices, shapeKeys])
  const shapeOptions = useMemo(() => chords.map((c) => findShapes(c, tuning)), [chords, tuning])
  const shapes = useMemo(() => voiceGuitar(chords, forcedShapes, tuning), [chords, forcedShapes, tuning])

  const cycle = (count: number, current: number, dir: 1 | -1) => mod(Math.max(0, current) + dir, count)

  const cyclePiano = (i: number, dir: 1 | -1) => {
    const options = pianoOptions[i]
    if (options.length < 2) return
    const at = options.findIndex((o) => sameNotes(o.notes, piano[i]))
    setPianoChoices((c) => ({ ...c, [i]: { key: pianoKeys[i], index: cycle(options.length, at, dir) } }))
  }

  const cycleShape = (i: number, dir: 1 | -1) => {
    const options = shapeOptions[i]
    if (options.length < 2) return
    const at = options.findIndex((s) => sameNotes(shapes[i]?.frets, s.frets))
    setShapeChoices((c) => ({ ...c, [i]: { key: shapeKeys[i], index: cycle(options.length, at, dir) } }))
  }

  return {
    piano,
    pianoLabels,
    pianoRanges,
    cyclePiano,
    shapes,
    shapeCounts: shapeOptions.map((o) => o.length),
    cycleShape,
  }
}
