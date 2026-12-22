import { describe, expect, it, vi } from 'vitest'

interface FakeNode {
  kind: string
  type: string
  curve: Float32Array | null
  gain: { value: number; calls: number[] }
  frequency: { value: number; calls: number[] }
  detune: { value: number; calls: number[] }
  Q: { value: number }
  connect: (target: FakeNode) => FakeNode
  start: () => void
  stop: () => void
  onended: (() => void) | null
  buffer: { length: number; getChannelData: () => Float32Array } | null
  loop: boolean
  setPeriodicWave: (wave: unknown) => void
}

const created: FakeNode[] = []

const param = () => {
  const calls: number[] = []
  const record = (v: number) => {
    calls.push(v)
  }
  return {
    value: 0,
    calls,
    setValueAtTime: record,
    linearRampToValueAtTime: record,
    setTargetAtTime: record,
  }
}

const make = (kind: string): FakeNode => {
  const node = {
    kind,
    type: '',
    curve: null,
    gain: param(),
    frequency: param(),
    detune: param(),
    Q: { value: 0 },
    connect: (target: FakeNode) => target,
    start: () => {},
    stop: () => {},
    onended: null,
    buffer: null,
    loop: false,
    setPeriodicWave: () => {},
  }
  created.push(node)
  return node
}

vi.mock('./graph', () => ({
  context: () => ({
    ctx: {
      sampleRate: 48000,
      createBuffer: (_: number, length: number) => {
        const data = new Float32Array(length)
        return { length, getChannelData: () => data }
      },
      createBufferSource: () => make('bufferSource'),
      createGain: () => make('gain'),
      createBiquadFilter: () => make('biquad'),
      createWaveShaper: () => make('shaper'),
      createOscillator: () => make('oscillator'),
      createPeriodicWave: (real: Float32Array, imag: Float32Array) => ({ real, imag }),
    },
    master: make('master'),
  }),
}))

import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from './instruments'
import { note } from './voice'

const catalogs = { chord: CHORD_SOUNDS, bass: BASS_SOUNDS, melody: MELODY_SOUNDS } as const

describe('instrument catalogs', () => {
  it('ship the new piano and orchestral sounds', () => {
    expect(CHORD_SOUNDS.piano.name).toBe('Piano')
    expect(CHORD_SOUNDS.harpsichord).toBeDefined()
    for (const id of ['tuttiStrings', 'spiccato']) {
      expect(CHORD_SOUNDS[id]).toBeDefined()
      expect(MELODY_SOUNDS[id]).toBe(CHORD_SOUNDS[id])
    }
    for (const id of [
      'piano',
      'violin',
      'detache',
      'cello',
      'organ',
      'bombarde',
      'bagpipe',
      'oboe',
      'clarinet',
      'bassoon',
      'horn',
    ]) {
      expect(MELODY_SOUNDS[id]).toBeDefined()
    }
  })

  it('ships a banjo, a mandolin, an acoustic guitar and an acoustic bass as plucked strings', () => {
    expect(MELODY_SOUNDS.banjo.string).toBeDefined()
    expect(MELODY_SOUNDS.mandolin.string?.courses).toHaveLength(2)
    expect(CHORD_SOUNDS.acousticGuitar.string?.strum).toBeGreaterThan(0)
    expect(MELODY_SOUNDS.acousticGuitar).toBe(CHORD_SOUNDS.acousticGuitar)
    expect(BASS_SOUNDS.acousticBass.string).toBeDefined()
  })

  for (const [bus, sounds] of Object.entries(catalogs)) {
    for (const [id, inst] of Object.entries(sounds)) {
      it(`renders ${bus}/${id} with finite values and a sane peak`, () => {
        created.length = 0
        const level = 0.5
        note(60, 0, 1, level, inst, bus as 'chords' | 'bass')

        if (inst.string) {
          const sources = created.filter((n) => n.kind === 'bufferSource')
          expect(sources).toHaveLength(1)
          expect(created.filter((n) => n.kind === 'oscillator')).toHaveLength(0)
          const samples = sources[0].buffer?.getChannelData() ?? new Float32Array()
          expect(samples.length).toBeGreaterThan(0)
          expect(Math.max(...samples)).toBeGreaterThan(0)
          const env = created.find((n) => n.kind === 'gain' && n.gain.calls.length > 0)
          expect(Math.max(...(env?.gain.calls ?? [0]))).toBeLessThanOrEqual(level)
          return
        }

        if (inst.engine) {
          const sounding = created.filter((n) => n.kind === 'oscillator' || n.kind === 'bufferSource')
          expect(sounding.length).toBeGreaterThan(0)
          for (const n of created) {
            for (const v of [n.frequency.value, n.gain.value, ...n.frequency.calls, ...n.gain.calls])
              expect(Number.isFinite(v)).toBe(true)
          }
          const env = created.find((n) => n.kind === 'gain')
          expect(Math.max(...(env?.gain.calls ?? [0]))).toBeLessThanOrEqual(level)
          expect(Math.max(...(env?.gain.calls ?? [0]))).toBeGreaterThan(0)
          return
        }

        const oscs = created.filter((n) => n.kind === 'oscillator' && n.frequency.value > 0)
        expect(oscs.length).toBe(inst.oscs.length + (inst.vibrato ? 1 : 0))
        oscs.forEach((o) => expect(Number.isFinite(o.frequency.value)).toBe(true))

        const gains = created.filter((n) => n.kind === 'gain')
        const mix = gains.filter((g) => g.gain.calls.length === 0).reduce((s, g) => s + g.gain.value, 0)
        expect(mix).toBeCloseTo(1, 5)

        const env = gains.find((g) => g.gain.calls.length > 0)
        expect(env).toBeDefined()
        const calls = env?.gain.calls ?? []
        calls.forEach((v) => expect(Number.isFinite(v)).toBe(true))
        expect(Math.max(...calls)).toBeLessThanOrEqual(level)
        expect(Math.max(...calls)).toBeGreaterThan(0)

        created
          .filter((n) => n.kind === 'biquad')
          .forEach((f) => {
            f.frequency.calls.forEach((v) => {
              expect(Number.isFinite(v)).toBe(true)
              expect(v).toBeGreaterThan(20)
              expect(v).toBeLessThan(20000)
            })
          })
      })
    }
  }
})
