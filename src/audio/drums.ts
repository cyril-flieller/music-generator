import type { DrumVoice } from '../theory/drums'
import { context, startTime } from './graph'
import { variantsFor } from './samples'
import { track } from './voice'

export interface DrumKit {
  name: string
  kick: { from: number; to: number; decay: number; click: number }
  snare: { tone: number; decay: number; filter: number; body: number }
  // With `metal`, the hats are the six square oscillators of the 808 at its ratios (scaled by `pitch`) through a bandpass
  // at `band` and the highpass at `filter`, in place of noise.
  hat: { filter: number; closed: number; open: number; level: number; metal?: { pitch: number; band: number } }
  tom: { from: number; to: number; decay: number }
  lowpass?: number
  level: number
  // Recordings of the kit (see samples.ts). The oscillator recipe above stays as what plays while the bank is not loaded,
  // and for the voices the bank has no recording of.
  sample?: {
    bank: string
    // The velocity is raised to this power before it picks a layer: below 1 hits harder.
    push?: number
    // A trim of each voice on top of the kit level, for the recordings only, that sets it where its synthesized voice sits.
    balance?: Partial<Record<DrumVoice, number>>
    // The processing of a recorded hit, in the order highpass, lowpass, saturation.
    highpass?: number
    lowpass?: number
    drive?: number
  }
}

export const DRUM_KITS: Record<string, DrumKit> = {
  acoustic: {
    name: 'Acoustic',
    kick: { from: 120, to: 50, decay: 0.35, click: 0.4 },
    snare: { tone: 190, decay: 0.18, filter: 1800, body: 0.5 },
    hat: { filter: 8000, closed: 0.05, open: 0.35, level: 0.35 },
    tom: { from: 170, to: 110, decay: 0.35 },
    level: 0.9,
    sample: {
      bank: 'drums/close',
      balance: {
        closedHat: 1.11,
        crash: 1.1,
        kick: 0.71,
        openHat: 2.68,
        ride: 2.22,
        rim: 0.91,
        snare: 0.56,
        tom: 0.85,
      },
    },
  },
  rock: {
    name: 'Big rock',
    kick: { from: 110, to: 45, decay: 0.5, click: 0.6 },
    snare: { tone: 180, decay: 0.28, filter: 1500, body: 0.7 },
    hat: { filter: 7000, closed: 0.06, open: 0.45, level: 0.4 },
    tom: { from: 150, to: 90, decay: 0.45 },
    level: 1,
    sample: {
      bank: 'drums/rock',
      push: 0.6,
      balance: {
        closedHat: 1.19,
        crash: 1.04,
        kick: 0.91,
        openHat: 2.2,
        ride: 1.79,
        rim: 0.79,
        snare: 0.7,
        tom: 0.91,
      },
    },
  },
  tr808: {
    name: '808',
    kick: { from: 90, to: 38, decay: 0.9, click: 0.1 },
    snare: { tone: 230, decay: 0.22, filter: 1200, body: 0.6 },
    hat: { filter: 9000, closed: 0.035, open: 0.25, level: 0.3, metal: { pitch: 1, band: 10000 } },
    tom: { from: 140, to: 80, decay: 0.5 },
    level: 0.9,
  },
  tr909: {
    name: 'Electronic 909',
    kick: { from: 150, to: 48, decay: 0.45, click: 0.7 },
    snare: { tone: 210, decay: 0.2, filter: 2500, body: 0.4 },
    hat: { filter: 10000, closed: 0.04, open: 0.3, level: 0.35, metal: { pitch: 1.12, band: 11000 } },
    tom: { from: 190, to: 120, decay: 0.3 },
    level: 0.9,
  },
  lofi: {
    name: 'Lo-fi dusty',
    kick: { from: 100, to: 50, decay: 0.3, click: 0.2 },
    snare: { tone: 170, decay: 0.15, filter: 1400, body: 0.6 },
    hat: { filter: 6000, closed: 0.04, open: 0.2, level: 0.25 },
    tom: { from: 150, to: 100, decay: 0.3 },
    lowpass: 2800,
    level: 0.8,
    sample: {
      bank: 'drums/close',
      highpass: 180,
      lowpass: 3200,
      drive: 3,
      balance: {
        closedHat: 0.47,
        crash: 0.37,
        kick: 0.48,
        openHat: 0.67,
        ride: 0.91,
        rim: 0.3,
        snare: 0.16,
        tom: 0.22,
      },
    },
  },
  jazz: {
    name: 'Jazz brushes',
    kick: { from: 90, to: 50, decay: 0.3, click: 0.1 },
    snare: { tone: 200, decay: 0.35, filter: 1100, body: 0.2 },
    hat: { filter: 7000, closed: 0.06, open: 0.4, level: 0.22 },
    tom: { from: 140, to: 100, decay: 0.4 },
    lowpass: 6000,
    level: 0.7,
    sample: {
      bank: 'drums/brush',
      balance: {
        closedHat: 0.37,
        crash: 2.88,
        kick: 2.55,
        openHat: 0.65,
        ride: 0.59,
        rim: 0.73,
        snare: 0.61,
        tom: 0.78,
      },
    },
  },
  trap: {
    name: 'Trap',
    kick: { from: 70, to: 32, decay: 1.4, click: 0.3 },
    snare: { tone: 260, decay: 0.16, filter: 3000, body: 0.5 },
    hat: { filter: 11000, closed: 0.025, open: 0.2, level: 0.32, metal: { pitch: 1.25, band: 12000 } },
    tom: { from: 120, to: 70, decay: 0.6 },
    level: 0.95,
  },
  techno: {
    name: 'Techno',
    kick: { from: 160, to: 45, decay: 0.38, click: 0.9 },
    snare: { tone: 240, decay: 0.12, filter: 4000, body: 0.3 },
    hat: { filter: 12000, closed: 0.03, open: 0.22, level: 0.3, metal: { pitch: 1.35, band: 13000 } },
    tom: { from: 220, to: 140, decay: 0.25 },
    level: 0.95,
  },
  vintage: {
    name: 'Vintage 70s',
    kick: { from: 105, to: 55, decay: 0.28, click: 0.3 },
    snare: { tone: 180, decay: 0.2, filter: 1300, body: 0.8 },
    hat: { filter: 6500, closed: 0.05, open: 0.3, level: 0.3 },
    tom: { from: 160, to: 110, decay: 0.4 },
    lowpass: 4500,
    level: 0.85,
    sample: {
      bank: 'drums/vintage',
      lowpass: 5000,
      drive: 1.5,
      balance: {
        closedHat: 0.43,
        crash: 0.46,
        kick: 0.41,
        openHat: 0.77,
        ride: 0.96,
        rim: 0.33,
        snare: 0.3,
        tom: 0.58,
      },
    },
  },
}

let noise: AudioBuffer | null = null

function noiseBuffer(ctx: AudioContext) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

// The General MIDI notes the recordings of a bank are filed under. The clap has no recording.
const ROOTS: Partial<Record<DrumVoice, number>> = {
  kick: 36,
  rim: 37,
  snare: 38,
  closedHat: 42,
  openHat: 46,
  tom: 47,
  crash: 49,
  ride: 51,
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const robins = new Map<string, { last: number; random: () => number }>()

// The round robin of the next hit of a voice: never the one before, drawn from a stream seeded by the voice and its bank,
// so a song plays the same hits every time it starts from a fresh state.
export function nextRobin(key: string, count: number): number {
  if (count <= 1) return 0
  let state = robins.get(key)
  if (!state) {
    let seed = 0
    for (const c of key) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0
    state = { last: -1, random: seeded(seed) }
    robins.set(key, state)
  }
  const first = state.last < 0
  const step = first ? Math.floor(state.random() * count) : 1 + Math.floor(state.random() * (count - 1))
  state.last = first ? step : (state.last + step) % count
  return state.last
}

interface Ringing {
  source: AudioBufferSourceNode
  gain: GainNode
  start: number
  end: number
}

let openHats: Ringing[] = []

export function resetDrums() {
  robins.clear()
  openHats = []
}

// A closed hat shuts the open ones still ringing at that moment.
function choke(t: number) {
  openHats = openHats.filter((h) => h.end > t - 4)
  for (const h of openHats) {
    if (h.start >= t || h.end <= t) continue
    h.gain.gain.setTargetAtTime(0, t, 0.008)
    h.source.stop(t + 0.06)
    h.end = t
  }
}

// The six squares of the 808 hat, in Hz.
export const METAL_HZ = [205.3, 304.4, 369.6, 522.7, 540, 800]

// The squares are turned up against the noise hat of the same kit: most of their energy sits under the highpass.
export const METAL_TRIM = 1.6

const curves = new Map<number, Float32Array<ArrayBuffer>>()

function saturation(amount: number) {
  let curve = curves.get(amount)
  if (!curve) {
    curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++)
      curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * amount) / Math.tanh(amount)
    curves.set(amount, curve)
  }
  return curve
}

function recorded(voice: DrumVoice, kit: DrumKit, velocity: number) {
  const root = ROOTS[voice]
  const sample = kit.sample
  if (!sample || root === undefined) return null
  const found = variantsFor(sample.bank, root, velocity ** (sample.push ?? 1))
  if (!found) return null
  return { buffer: found.buffers[nextRobin(`${sample.bank}/${voice}`, found.buffers.length)], gain: found.gain, sample }
}

export function playDrum(voice: DrumVoice, kitId: string, delay = 0, velocity = 1) {
  const { ctx, master } = context('drums')
  const kit = DRUM_KITS[kitId] ?? DRUM_KITS.acoustic
  const t = startTime(delay)
  if (voice === 'closedHat') choke(t)
  const hit = recorded(voice, kit, velocity)
  if (hit) {
    const { buffer, sample } = hit
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const gain = ctx.createGain()
    gain.gain.value = kit.level * (sample.balance?.[voice] ?? 1) * hit.gain
    let tail: AudioNode = source.connect(gain)
    if (sample.highpass) {
      const f = ctx.createBiquadFilter()
      f.type = 'highpass'
      f.frequency.value = sample.highpass
      tail = tail.connect(f)
    }
    if (sample.lowpass) {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = sample.lowpass
      tail = tail.connect(f)
    }
    if (sample.drive) {
      const shaper = ctx.createWaveShaper()
      shaper.curve = saturation(sample.drive)
      tail = tail.connect(shaper)
    }
    tail.connect(master)
    source.start(t)
    if (voice === 'openHat') openHats.push({ source, gain, start: t, end: t + buffer.duration })
    track([source], 'drums')
    return
  }
  const out = ctx.createGain()
  out.gain.value = kit.level * velocity
  if (kit.lowpass) {
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = kit.lowpass
    out.connect(lp).connect(master)
  } else out.connect(master)

  const env = (peak: number, decay: number, start = t) => {
    const g = ctx.createGain()
    g.gain.setValueAtTime(peak, start)
    g.gain.exponentialRampToValueAtTime(0.0001, start + decay)
    g.connect(out)
    return g
  }
  const tone = (type: OscillatorType, from: number, to: number, decay: number, peak: number) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + decay * 0.6)
    osc.connect(env(peak, decay))
    osc.start(t)
    osc.stop(t + decay + 0.05)
    return osc
  }
  const hiss = (type: BiquadFilterType, freq: number, decay: number, peak: number, start = t) => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx)
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    src.connect(f).connect(env(peak, decay, start))
    src.start(start)
    src.stop(start + decay + 0.05)
    return src
  }

  const { kick, snare, hat, tom } = kit
  const metal = (decay: number) => {
    const shape = hat.metal as { pitch: number; band: number }
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = shape.band
    band.Q.value = 0.5
    const high = ctx.createBiquadFilter()
    high.type = 'highpass'
    high.frequency.value = hat.filter
    const sum = ctx.createGain()
    sum.gain.value = METAL_TRIM
    band.connect(high).connect(sum).connect(env(hat.level, decay))
    return METAL_HZ.map((hz) => {
      const osc = ctx.createOscillator()
      osc.type = 'square'
      osc.frequency.value = hz * shape.pitch
      osc.connect(band)
      osc.start(t)
      osc.stop(t + decay + 0.05)
      return osc
    })
  }
  const sources = (): AudioScheduledSourceNode[] => {
    switch (voice) {
      case 'kick':
        return [tone('sine', kick.from, kick.to, kick.decay, 1), tone('triangle', 900, 200, 0.02, kick.click * 0.5)]
      case 'snare':
        return [
          hiss('bandpass', snare.filter, snare.decay, 0.9),
          tone('triangle', snare.tone, snare.tone * 0.8, 0.12, snare.body),
        ]
      case 'clap':
        return [0, 0.012, 0.024, 0.036].map((dt, i) => hiss('bandpass', 1500, i === 3 ? 0.18 : 0.03, 0.7, t + dt))
      case 'rim':
        return [tone('square', 1700, 1600, 0.03, 0.3), hiss('highpass', 3000, 0.02, 0.3)]
      case 'closedHat':
        return hat.metal ? metal(hat.closed) : [hiss('highpass', hat.filter, hat.closed, hat.level)]
      case 'openHat':
        return hat.metal ? metal(hat.open) : [hiss('highpass', hat.filter, hat.open, hat.level)]
      case 'ride':
        return [hiss('bandpass', 5500, 0.7, 0.25), tone('sine', 3200, 3100, 0.5, 0.05)]
      case 'crash':
        return [hiss('highpass', 4000, 1.4, 0.45)]
      case 'tom':
        return [tone('sine', tom.from, tom.to, tom.decay, 0.9)]
    }
  }
  track(sources(), 'drums')
}
