import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeContext, type FakeNode } from '../test/audioFake'

const shared = vi.hoisted(() => ({ ctx: null as unknown as AudioContext, master: null as unknown }))

vi.mock('./graph', () => ({
  context: () => ({ ctx: shared.ctx, master: shared.master }),
  startTime: (delay: number) => delay + 1,
}))

import { DRUM_KITS, METAL_HZ, METAL_TRIM, playDrum, resetDrums } from './drums'

const RATE = 48000
let nodes: FakeNode[] = []

const play = (voice: 'closedHat' | 'openHat', kit: string, velocity = 1) => {
  const fake = fakeContext(RATE)
  shared.ctx = fake.ctx
  shared.master = fake.ctx.createGain()
  nodes = fake.nodes
  playDrum(voice, kit, 0, velocity)
}

beforeEach(() => resetDrums())

// A biquad as the Web Audio spec has it, for the two filters of the hat.
function biquad(type: 'bandpass' | 'highpass', hz: number, q: number, input: Float64Array) {
  const w = (2 * Math.PI * hz) / RATE
  const alpha = Math.sin(w) / (2 * q)
  const cos = Math.cos(w)
  const [b0, b1, b2] = type === 'bandpass' ? [alpha, 0, -alpha] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
  const a0 = 1 + alpha
  const a1 = -2 * cos
  const a2 = 1 - alpha
  const out = new Float64Array(input.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let n = 0; n < input.length; n++) {
    const y = (b0 * input[n] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = input[n]
    y2 = y1
    y1 = y
    out[n] = y
  }
  return out
}

const rms = (x: Float64Array, from: number) => {
  let sum = 0
  for (let n = from; n < x.length; n++) sum += x[n] ** 2
  return Math.sqrt(sum / (x.length - from))
}

// The hat of a kit through the same filters, with the squares band-limited, against its noise hat.
function levels(kit: string) {
  const { hat } = DRUM_KITS[kit]
  const metal = hat.metal!
  const length = RATE
  const squares = new Float64Array(length)
  for (const base of METAL_HZ) {
    const hz = base * metal.pitch
    for (let k = 1; k * hz < RATE / 2; k += 2)
      for (let n = 0; n < length; n++) squares[n] += (4 / (Math.PI * k)) * Math.sin((2 * Math.PI * k * hz * n) / RATE)
  }
  const ringing = biquad('highpass', hat.filter, 1, biquad('bandpass', metal.band, 0.5, squares))
  let seed = 7
  const noise = new Float64Array(length).map(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 31 - 1
  })
  const hiss = biquad('highpass', hat.filter, 1, noise)
  return { metal: rms(ringing, 4800) * METAL_TRIM, noise: rms(hiss, 4800) }
}

describe('the electronic hats', () => {
  for (const kit of ['tr808', 'tr909', 'trap', 'techno']) {
    describe(kit, () => {
      it('plays six squares at the ratios of the 808 through a bandpass and a highpass', () => {
        play('closedHat', kit)
        const { metal } = DRUM_KITS[kit].hat
        const squares = nodes.filter((n) => n.kind === 'oscillator')
        expect(squares.map((s) => s.type)).toEqual(Array(6).fill('square'))
        expect(squares.map((s) => s.frequency.value)).toEqual(METAL_HZ.map((hz) => hz * metal!.pitch))
        const filters = nodes.filter((n) => n.kind === 'biquad')
        expect(filters.find((f) => f.type === 'bandpass')?.frequency.value).toBe(metal!.band)
        expect(filters.find((f) => f.type === 'highpass')?.frequency.value).toBe(DRUM_KITS[kit].hat.filter)
        expect(nodes.filter((n) => n.kind === 'bufferSource')).toHaveLength(0)
      })

      it('keeps the open hat longer than the closed one', () => {
        play('closedHat', kit)
        const closed = Math.max(...nodes.filter((n) => n.kind === 'oscillator').flatMap((n) => n.stopped))
        play('openHat', kit)
        const open = Math.max(...nodes.filter((n) => n.kind === 'oscillator').flatMap((n) => n.stopped))
        expect(open).toBeGreaterThan(closed)
      })

      it('sits within 2 dB of the noise hat it replaces', () => {
        const { metal, noise } = levels(kit)
        expect(Math.abs(20 * Math.log10(metal / noise))).toBeLessThan(2)
      })
    })
  }

  it('gives each kit its own color', () => {
    const colors = ['tr808', 'tr909', 'trap', 'techno'].map((k) => JSON.stringify(DRUM_KITS[k].hat.metal))
    expect(new Set(colors).size).toBe(4)
  })

  it('leaves the kits without metal on noise', () => {
    play('closedHat', 'lofi')
    expect(nodes.filter((n) => n.kind === 'oscillator')).toHaveLength(0)
    expect(nodes.filter((n) => n.kind === 'bufferSource')).toHaveLength(1)
  })
})
