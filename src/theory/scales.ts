import { spell, type SpelledNote } from './notes'

export interface ScaleFamily {
  id: string
  name: string
  steps: number[]
  modes: string[]
}

export const FAMILIES: ScaleFamily[] = [
  {
    id: 'major',
    name: 'Major',
    steps: [2, 2, 1, 2, 2, 2, 1],
    modes: ['Ionian (major)', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian (natural minor)', 'Locrian'],
  },
  {
    id: 'harmonic',
    name: 'Harmonic minor',
    steps: [2, 1, 2, 2, 1, 3, 1],
    modes: ['Harmonic minor', 'Locrian ♮6', 'Ionian ♯5', 'Dorian ♯4', 'Phrygian dominant', 'Lydian ♯2', 'Ultralocrian'],
  },
  {
    id: 'melodic',
    name: 'Melodic minor',
    steps: [2, 1, 2, 2, 2, 2, 1],
    modes: [
      'Melodic minor',
      'Dorian ♭2',
      'Lydian augmented',
      'Lydian dominant',
      'Mixolydian ♭6',
      'Locrian ♮2',
      'Altered',
    ],
  },
]

export interface Mode {
  id: string
  family: ScaleFamily
  index: number
  name: string
  intervals: number[]
}

export const modeId = (familyId: string, index: number) => `${familyId}-${index}`

export function getMode(id: string): Mode {
  const [familyId, idx] = id.split('-')
  const family = FAMILIES.find((f) => f.id === familyId)
  const index = Number(idx)
  if (!family || !(index >= 0 && index < 7)) throw new Error(`Unknown mode: ${id}`)
  const steps = [...family.steps.slice(index), ...family.steps.slice(0, index)]
  const intervals = steps.slice(0, 6).reduce((acc, s) => [...acc, acc[acc.length - 1] + s], [0])
  return { id, family, index, name: family.modes[index], intervals }
}

export const ALL_MODES: Mode[] = FAMILIES.flatMap((f) => f.modes.map((_, i) => getMode(modeId(f.id, i))))

export function scaleNotes(tonic: SpelledNote, mode: Mode): SpelledNote[] {
  return mode.intervals.map((iv, i) => spell(tonic.letter + i, tonic.pc + iv))
}
