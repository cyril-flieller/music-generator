import { describe, expect, it } from 'vitest'
import { DRONE_PRESETS } from '../../song/dronePresets'
import { scaleOf } from '../../test/helpers'
import { buildChord } from '../../theory/chords'
import { DRONE_CATALOG, paramAt } from '../../theory/drone/patch'
import { droneVoicing } from '../../theory/drone/voicing'
import { mod } from '../../theory/notes'
import { DroneEngine, type DroneMessage } from './engine'

const KEYS: [string, string][] = [
  ['A', 'major-5'],
  ['C', 'major-0'],
  ['E', 'major-5'],
  ['F#', 'major-0'],
  ['B', 'major-6'],
]
const DEGREES = [0, 3, 4, 5, 6]

// G5, 784 Hz: the octave and fifth of the highest tonic the key setting offers (B, 59 at octave 1) is 78. Above it a
// drone voice stops sitting under the melody and reads as a lead.
const CEILING = 79

describe.each(DRONE_PRESETS)('the voices of $name', (preset) => {
  const patch = preset.patch()

  it.each(KEYS)('stay on the chord or key tones and under the ceiling in %s %s', (key, mode) => {
    const scale = scaleOf(key, mode)
    const chords = DEGREES.map((d) => buildChord(scale, d, d % 2 ? '7' : 'triad'))
    const keyTones = new Set(scale.map((n) => n.pc))
    droneVoicing(patch.notes.follow, scale, chords, patch.notes.octave).forEach((voices, i) => {
      const tones = new Set((patch.notes.follow === 'key' ? scale : chords[i].tones).map((n) => n.pc))
      voices.forEach((midi, v) => {
        if (!patch.notes.voices[v]) return
        expect(tones.has(mod(midi, 12)), `voice ${v + 1} on chord ${i + 1}`).toBe(true)
        expect(keyTones.has(mod(midi, 12))).toBe(true)
        expect(midi).toBeLessThanOrEqual(CEILING)
      })
    })
  })

  it('scatters the grains by no more than a few semitones at the home position', () => {
    const grain = DRONE_CATALOG.gLevel.value(paramAt(patch, 'gLevel', patch.puck))
    const scatter = DRONE_CATALOG.gScatter.value(paramAt(patch, 'gScatter', patch.puck))
    if (patch.layers.grain && grain > 0.05) expect(scatter).toBeLessThanOrEqual(3)
  })
})

const RATE = 48000
const BLOCK = 128
const SIZE = 1 << 16

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(angle * k)
        const wi = Math.sin(angle * k)
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * wr - im[b] * wi
        const ti = re[b] * wi + im[b] * wr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
}

// The peaks of a preset playing its key voices, in dB under the loudest one.
function peaks(name: string): { hz: number; db: number }[] {
  const preset = DRONE_PRESETS.find((p) => p.name === name)!
  const patch = preset.patch()
  const scale = scaleOf('A', 'major-5')
  const voices = droneVoicing(patch.notes.follow, scale, [buildChord(scale, 0, 'triad')], patch.notes.octave)[0]
  const engine = new DroneEngine(RATE)
  const messages: DroneMessage[] = [
    { type: 'clock', at: 0, bars: 0, bpm: 112, beats: 4 },
    { type: 'patch', at: 0, patch, fade: 0.01 },
    { type: 'notes', at: 0, voices, glide: 0 },
  ]
  messages.forEach((m) => engine.post(m))
  const signal = new Float64Array(SIZE)
  const l = new Float32Array(BLOCK)
  const r = new Float32Array(BLOCK)
  const skip = RATE / 2
  for (let i = 0; i < skip + SIZE; i += BLOCK) {
    engine.process(l, r, BLOCK, i)
    for (let k = 0; k < BLOCK; k++) if (i + k >= skip && i + k - skip < SIZE) signal[i + k - skip] = l[k] + r[k]
  }
  const re = signal.map((x, i) => x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)))
  const im = new Float64Array(SIZE)
  fft(re, im)
  const mag = Array.from({ length: SIZE / 2 }, (_, i) => Math.hypot(re[i], im[i]))
  const top = Math.max(...mag)
  const found: { hz: number; db: number }[] = []
  for (let i = 1; i < mag.length - 1; i++)
    if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1] && mag[i] > top * 0.03)
      found.push({ hz: (i * RATE) / SIZE, db: 20 * Math.log10(mag[i] / top) })
  return found
}

// Between these, a partial is heard as a note. Above, as brightness: the highest voices of the presets sit near
// 700 Hz and their partials above 2 kHz are the colour of the sound.
const NOTE_BAND = [400, 2000]
const A_MINOR = new Set([9, 11, 0, 2, 4, 5, 7])
// A tone this far under the loudest one is a coloured overtone, above it a note of its own.
const STRAY = -15

describe.each(DRONE_PRESETS)('the spectrum of $name in A minor', (preset) => {
  it('has no tone off the key, off pitch or high above the others', () => {
    const stray = peaks(preset.name)
      .filter(({ hz, db }) => hz >= NOTE_BAND[0] && hz <= NOTE_BAND[1] && db > STRAY)
      .filter(({ hz }) => {
        const m = 69 + 12 * Math.log2(hz / 440)
        return !A_MINOR.has(mod(Math.round(m), 12)) || Math.abs(m - Math.round(m)) > 0.4
      })
    expect(stray).toEqual([])
  })
})
