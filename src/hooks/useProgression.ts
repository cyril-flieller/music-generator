import { useMemo } from 'react'
import type { PickerGroup, PickerItem } from '../components/ProgressionPicker'
import { buildChord, type Alter, type ChordType, type Quality, type Seventh } from '../theory/chords'
import { FEELS, PRESETS, feelOf, pickerPresets, presetChords, type Preset } from '../theory/presets'
import { RANDOM, categoryOf, type Progression } from '../theory/progression'
import { getMode } from '../theory/scales'
import { randomSeed } from '../song/actions'
import type { SongEditor } from './useSongEditor'

export function useProgression({ state, draft, derived, dispatch }: SongEditor, groove: boolean) {
  const { key, mode, source, modified, slots } = draft.chords
  const { length, slotIds } = state

  const { scale, chords } = derived
  const progression = useMemo<Progression>(
    () => ({ source, modified, slots: slots.map((s, i) => ({ ...s, id: slotIds[i] })) }),
    [source, modified, slots, slotIds],
  )

  const isRandom = progression.source === RANDOM
  const currentPreset = PRESETS.find((p) => p.name === progression.source)
  const presets = useMemo(() => pickerPresets(length, mode, categoryOf(scale)), [length, mode, scale])
  const pickerGroups = useMemo<PickerGroup[]>(() => {
    const orphan =
      currentPreset && !presets.suggested.includes(currentPreset) && !presets.other.includes(currentPreset)
        ? currentPreset
        : undefined
    const item = (p: Preset): PickerItem => {
      const romans = presetChords(p).map((c) => buildChord(scale, c.degree, c.type).roman)
      return { value: p.name, label: p.name, detail: romans.join(' '), romans, feel: FEELS[feelOf(p)].name }
    }
    return [
      {
        items: [
          { value: RANDOM, label: 'Randomize chords', detail: 'New chords from the scale', action: true },
          ...(orphan ? [item(orphan)] : []),
        ],
      },
      { label: `Presets for ${getMode(mode).name}`, items: presets.suggested.map(item) },
      { label: 'Other presets', items: presets.other.map(item) },
    ]
  }, [currentPreset, presets, scale, mode])

  const pickerHint =
    presets.suggested.length + presets.other.length === 0 ? `No presets for ${length} chords` : undefined

  const seeded = () => ({ seed: randomSeed(), groove })

  return {
    root: key,
    mode,
    length,
    progression,
    scale,
    chords,
    isRandom,
    currentPreset,
    pickerGroups,
    pickerHint,
    setRoot: (root: string) => dispatch({ type: 'progression/key', key: root }),
    setMode: (next: string) => dispatch({ type: 'progression/mode', mode: next }),
    regenerate: () => dispatch({ type: 'progression/regenerate', ...seeded() }),
    newKey: () => dispatch({ type: 'progression/newKey', seed: randomSeed() }),
    changeLength: (n: number) => dispatch({ type: 'progression/length', length: n, ...seeded() }),
    choose: (next: string) => dispatch({ type: 'progression/choose', source: next, ...seeded() }),
    toggleLock: (index: number) => dispatch({ type: 'progression/toggleLock', index }),
    setType: (index: number, chordType: ChordType) => dispatch({ type: 'progression/setType', index, chordType }),
    setQuality: (index: number, quality: Quality | null) =>
      dispatch({ type: 'progression/setQuality', index, quality }),
    setAlter: (index: number, alter: Alter | null) => dispatch({ type: 'progression/setAlter', index, alter }),
    setSeventh: (index: number, seventh: Seventh) => dispatch({ type: 'progression/setSeventh', index, seventh }),
    setDegree: (index: number, degree: number) => dispatch({ type: 'progression/setDegree', index, degree }),
    reroll: (index: number) => dispatch({ type: 'progression/reroll', index, seed: randomSeed() }),
    vary: () => dispatch({ type: 'progression/vary', seed: randomSeed() }),
    swap: (from: number, to: number) => dispatch({ type: 'progression/swap', from, to }),
  }
}

export type ProgressionControls = ReturnType<typeof useProgression>
