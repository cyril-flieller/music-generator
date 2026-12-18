import type { Role } from './chords'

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
}

export interface Rhythm {
  name: string
  genre: string
  onsets: [number, number][]
}
