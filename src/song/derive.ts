import { BASS_TUNINGS, RHYTHMS, bassLine } from '../theory/bass'
import type { BassNote } from '../theory/bassTypes'
import { buildChord, type Chord } from '../theory/chords'
import { CHANGE_PATTERNS } from '../theory/comping'
import { DRUM_PATTERNS, patternRows, type DrumVoice, type Hit } from '../theory/drums'
import { parseNote, type SpelledNote } from '../theory/notes'
import { seededRng } from '../theory/random'
import type { Slot } from '../theory/presets'
import { getMode, scaleNotes } from '../theory/scales'
import { chordTimeline, type ChordTimeline } from '../theory/timeline'
import { barBeats, type Meter } from '../theory/time'
import { forcedOf } from '../voicing/choices'
import { voicePiano } from '../voicing/piano'
import { defaultDrums } from './scene'
import type { Scene, SceneBass, SceneChords, SceneDrums } from './types'
import { pianoKeysOf } from './voicing'

export const sceneScale = (c: Pick<SceneChords, 'key' | 'mode'>): SpelledNote[] =>
  scaleNotes(parseNote(c.key), getMode(c.mode))

export const chordsOf = (slots: Slot[], scale: SpelledNote[]): Chord[] =>
  slots.map((s) => buildChord(scale, s.degree, s.type, s.quality))

export const sceneChords = (c: SceneChords): Chord[] => chordsOf(c.slots, sceneScale(c))

// The bass notes of a scene, with the seed of each bar given by seedOf. A bar without a stored seed uses its position.
export const sceneBassLine = (
  chords: Chord[],
  scale: SpelledNote[],
  bass: SceneBass,
  seedOf: (bar: number) => number,
  meter?: Meter,
) =>
  bassLine(chords, bass.style, scale, (i) => seededRng(seedOf(i)), RHYTHMS[bass.rhythm], {
    ...bass.options,
    tuning: (BASS_TUNINGS[bass.tuningId] ?? BASS_TUNINGS.standard).notes,
    meter,
  })

interface Harmony {
  scale: SpelledNote[]
  chords: Chord[]
  timeline: ChordTimeline
  piano: number[][]
}

// Everything the editor, the playback and the song compile need from a scene. Playback is always the piano
// voicing: the guitar shapes are display only and live with the view that shows them.
export interface DerivedScene extends Harmony {
  bass: BassNote[][]
  drumRows: Record<DrumVoice, Hit[]>
  of: Pick<Scene, 'meter' | 'chords' | 'bass' | 'drums'>
}

function harmonyOf(c: SceneChords, meter: Meter): Harmony {
  const scale = sceneScale(c)
  const chords = chordsOf(c.slots, scale)
  const timeline = chordTimeline(chords.length, CHANGE_PATTERNS[c.changes] ?? CHANGE_PATTERNS.bar, barBeats(meter))
  const piano = voicePiano(chords, forcedOf(c.pianoChoices, pianoKeysOf(chords)))
  return { scale, chords, timeline, piano }
}

const rowsOf = (drums: SceneDrums | null, meter: Meter) => {
  const d = drums ?? defaultDrums()
  return d.edits ?? patternRows(DRUM_PATTERNS[d.pattern], meter)
}

// A part of `previous` is reused as is when the module it comes from is the same object, so an edit to the
// drums does not rebuild the chords, and the previous derivation itself is returned when nothing it holds changed.
export function deriveScene(scene: Scene, previous?: DerivedScene): DerivedScene {
  const { meter, chords: c, bass, drums } = scene
  if (
    previous?.of.meter === meter &&
    previous.of.chords === c &&
    previous.of.bass === bass &&
    previous.of.drums === drums
  )
    return previous
  const reuse = previous?.of.meter === meter && previous.of.chords === c ? previous : undefined
  const harmony = reuse ?? harmonyOf(c, meter)
  const line =
    bass === null
      ? []
      : reuse?.of.bass === bass
        ? reuse.bass
        : sceneBassLine(harmony.chords, harmony.scale, bass, (i) => bass.bars[i]?.seed ?? i + 1, meter)
  const drumRows =
    previous?.of.drums === drums && previous.of.meter === meter ? previous.drumRows : rowsOf(drums, meter)
  return { ...harmony, bass: line, drumRows, of: { meter, chords: c, bass, drums } }
}
