import { defaultBass } from '../song/scene'
import { randomSeed } from '../song/actions'
import type { BassOptions, BassStyle } from '../theory/bass'
import type { SongEditor } from './useSongEditor'

export function useBassArrangement({ draft, derived, dispatch }: SongEditor) {
  const bass = draft.bass ?? defaultBass()

  return {
    line: derived.bass,
    style: bass.style,
    rhythm: bass.rhythm,
    options: bass.options,
    tuningId: bass.tuningId,
    sound: bass.sound,
    locks: draft.chords.slots.map((_, i) => bass.bars[i]?.locked ?? false),
    changeStyle: (style: BassStyle) => dispatch({ type: 'bass/style', style }),
    setRhythm: (rhythm: string) => dispatch({ type: 'bass/rhythm', rhythm }),
    setOptions: (options: BassOptions) => dispatch({ type: 'bass/options', options }),
    setTuningId: (tuningId: string) => dispatch({ type: 'bass/tuning', tuningId }),
    setSound: (sound: string) => dispatch({ type: 'bass/sound', sound }),
    regenerate: () => dispatch({ type: 'bass/regenerate', seed: randomSeed() }),
    regenerateBar: (bar: number) => dispatch({ type: 'bass/regenerateBar', bar, seed: randomSeed() }),
    toggleLock: (bar: number) => dispatch({ type: 'bass/toggleLock', bar }),
  }
}
