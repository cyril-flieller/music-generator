import type { Role } from './chords'
import type { Meter, MeterTagged } from './time'

export const BASS_STYLES = [
  'pedal',
  'root-fifth',
  'octave',
  'arpeggio',
  'smooth',
  'walking',
  'two-feel',
  'anticipation',
  'boogie',
  'funk',
] as const
export type BassStyle = (typeof BASS_STYLES)[number]

export const STYLE_LABELS: Record<BassStyle, string> = {
  pedal: 'Pedal',
  'root-fifth': 'Root-fifth',
  octave: 'Octaves',
  arpeggio: 'Arpeggio',
  smooth: 'Smooth line',
  walking: 'Walking',
  'two-feel': 'Two-feel',
  anticipation: 'Anticipation',
  boogie: 'Boogie',
  funk: 'Funk',
}

export const STYLE_HINTS: Record<BassStyle, string> = {
  pedal: 'Root only.',
  'root-fifth': 'Root, then the 5th or the octave.',
  octave: 'Root and octave, alternating.',
  arpeggio: 'Chord tones as an arpeggio.',
  smooth: 'Closest chord tone to the last bass note (inversions).',
  walking: 'Quarter notes walking to the next root.',
  'two-feel': 'Root and 5th on half notes, lead-in on beat 4.',
  anticipation: 'Next root played early, tied over the bar.',
  boogie: 'R 3 5 6 ♭7 and back, blues style.',
  funk: 'Root, octave and 7th in 16ths with ghost notes.',
}

export const STYLE_GROUPS: [string, BassStyle[]][] = [
  ['Basics', ['pedal', 'root-fifth', 'octave', 'arpeggio', 'smooth']],
  ['Jazz', ['walking', 'two-feel']],
  ['Groove', ['anticipation', 'boogie', 'funk']],
]

export type BassRole = Role | 'approach' | 'ghost'

export interface BassNote {
  midi: number
  beat: number
  beats: number
  role: BassRole
  string: number
  fret: number
  velocity: number
  hold?: number
  tied?: boolean
}

export interface BassOptions {
  jazz: boolean
  fill: boolean
  styleRhythm?: string
  tuning?: number[]
  meter?: Meter
}

export interface Rhythm extends MeterTagged {
  name: string
  genre: string
  onsets: [number, number][]
  // A phrase: one bar rhythm per chord, repeating over the progression. Its onsets are those of the first bar.
  steps?: Rhythm[]
}
