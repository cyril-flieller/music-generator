import type { Stroke } from '../theory/comping'
import type { Bus } from './fx'
import { startTime } from './graph'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { note } from './voice'

export function playChord(midis: number[], duration = 1.6, delay = 0, sound = 'keys', velocity = 1, stroke?: Stroke) {
  const start = startTime(delay)
  const level = 0.5 / Math.max(midis.length, 1)
  const inst = CHORD_SOUNDS[sound] ?? CHORD_SOUNDS.keys
  const ordered = stroke === 'up' ? [...midis].sort((a, b) => b - a) : [...midis].sort((a, b) => a - b)
  ordered.forEach((m, i) =>
    note(m, start + (stroke ? i * (inst.string?.strum ?? 0.02) : 0), duration, level, inst, 'chords', velocity),
  )
}

export function playBass(midi: number, duration: number, delay = 0, sound = 'finger', velocity = 1) {
  note(midi, startTime(delay), duration, 0.5, BASS_SOUNDS[sound] ?? BASS_SOUNDS.finger, 'bass', velocity)
}

export function playMelody(
  midi: number,
  duration: number,
  delay = 0,
  sound = 'lead',
  velocity = 1,
  bus: Bus = 'melody',
) {
  note(midi, startTime(delay), duration, 0.35, MELODY_SOUNDS[sound] ?? MELODY_SOUNDS.lead, bus, velocity)
}
