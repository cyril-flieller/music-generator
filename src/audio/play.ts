import { context, note } from './engine'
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
  const { ctx } = context()
  const start = ctx.currentTime + 0.02 + delay
  const level = (0.5 * velocity) / Math.max(midis.length, 1)
  const inst = CHORD_SOUNDS[sound] ?? CHORD_SOUNDS.keys
  const ordered = up ? [...midis].sort((a, b) => b - a) : [...midis].sort((a, b) => a - b)
  ordered.forEach((m, i) => note(m, start + (strum ? i * 0.02 : 0), duration, level, inst))
}

export function playBass(midi: number, duration: number, delay = 0, sound = 'finger', velocity = 1) {
  const { ctx } = context()
  note(midi, ctx.currentTime + 0.02 + delay, duration, 0.5 * velocity, BASS_SOUNDS[sound] ?? BASS_SOUNDS.finger)
}

export function playMelody(midi: number, duration: number, delay = 0, sound = 'lead') {
  const { ctx } = context()
  note(midi, ctx.currentTime + 0.02 + delay, duration, 0.35, MELODY_SOUNDS[sound] ?? MELODY_SOUNDS.lead)
}
