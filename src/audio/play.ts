import { note, startTime, type Bus } from './engine'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'

export function playChord(
  midis: number[],
  strum = false,
  duration = 1.6,
  delay = 0,
  sound = 'keys',
  velocity = 1,
  up = false,
) {
  const start = startTime(delay)
  const level = (0.5 * velocity) / Math.max(midis.length, 1)
  const inst = CHORD_SOUNDS[sound] ?? CHORD_SOUNDS.keys
  const ordered = up ? [...midis].sort((a, b) => b - a) : [...midis].sort((a, b) => a - b)
  ordered.forEach((m, i) => note(m, start + (strum ? i * 0.02 : 0), duration, level, inst))
}

export function playBass(midi: number, duration: number, delay = 0, sound = 'finger', velocity = 1) {
  note(midi, startTime(delay), duration, 0.5 * velocity, BASS_SOUNDS[sound] ?? BASS_SOUNDS.finger, 'bass')
}

export function playMelody(
  midi: number,
  duration: number,
  delay = 0,
  sound = 'lead',
  velocity = 1,
  bus: Bus = 'melody',
) {
  note(midi, startTime(delay), duration, 0.35 * velocity, MELODY_SOUNDS[sound] ?? MELODY_SOUNDS.lead, bus)
}
