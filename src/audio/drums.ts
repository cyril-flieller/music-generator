import type { DrumVoice } from '../theory/drums'
import { context, startTime, track } from './engine'

export interface DrumKit {
  name: string
  kick: { from: number; to: number; decay: number; click: number }
  snare: { tone: number; decay: number; filter: number; body: number }
  hat: { filter: number; closed: number; open: number; level: number }
  tom: { from: number; to: number; decay: number }
  lowpass?: number
  level: number
}

export const DRUM_KITS: Record<string, DrumKit> = {
  acoustic: {
    name: 'Acoustic',
    kick: { from: 120, to: 50, decay: 0.35, click: 0.4 },
    snare: { tone: 190, decay: 0.18, filter: 1800, body: 0.5 },
    hat: { filter: 8000, closed: 0.05, open: 0.35, level: 0.35 },
    tom: { from: 170, to: 110, decay: 0.35 },
    level: 0.9,
  },
  rock: {
    name: 'Big rock',
    kick: { from: 110, to: 45, decay: 0.5, click: 0.6 },
    snare: { tone: 180, decay: 0.28, filter: 1500, body: 0.7 },
    hat: { filter: 7000, closed: 0.06, open: 0.45, level: 0.4 },
    tom: { from: 150, to: 90, decay: 0.45 },
    level: 1,
  },
  tr808: {
    name: '808',
    kick: { from: 90, to: 38, decay: 0.9, click: 0.1 },
    snare: { tone: 230, decay: 0.22, filter: 1200, body: 0.6 },
    hat: { filter: 9000, closed: 0.035, open: 0.25, level: 0.3 },
    tom: { from: 140, to: 80, decay: 0.5 },
    level: 0.9,
  },
  tr909: {
    name: 'Electronic 909',
    kick: { from: 150, to: 48, decay: 0.45, click: 0.7 },
    snare: { tone: 210, decay: 0.2, filter: 2500, body: 0.4 },
    hat: { filter: 10000, closed: 0.04, open: 0.3, level: 0.35 },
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
  },
  jazz: {
    name: 'Jazz brushes',
    kick: { from: 90, to: 50, decay: 0.3, click: 0.1 },
    snare: { tone: 200, decay: 0.35, filter: 1100, body: 0.2 },
    hat: { filter: 7000, closed: 0.06, open: 0.4, level: 0.22 },
    tom: { from: 140, to: 100, decay: 0.4 },
    lowpass: 6000,
    level: 0.7,
  },
  trap: {
    name: 'Trap',
    kick: { from: 70, to: 32, decay: 1.4, click: 0.3 },
    snare: { tone: 260, decay: 0.16, filter: 3000, body: 0.5 },
    hat: { filter: 11000, closed: 0.025, open: 0.2, level: 0.32 },
    tom: { from: 120, to: 70, decay: 0.6 },
    level: 0.95,
  },
  techno: {
    name: 'Techno',
    kick: { from: 160, to: 45, decay: 0.38, click: 0.9 },
    snare: { tone: 240, decay: 0.12, filter: 4000, body: 0.3 },
    hat: { filter: 12000, closed: 0.03, open: 0.22, level: 0.3 },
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
  },
}

let noise: AudioBuffer | null = null

function noiseBuffer(ctx: AudioContext) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

export function playDrum(voice: DrumVoice, kitId: string, delay = 0, velocity = 1) {
  const { ctx, master } = context('drums')
  const kit = DRUM_KITS[kitId] ?? DRUM_KITS.acoustic
  const t = startTime(delay)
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
  switch (voice) {
    case 'kick':
      return track(
        [tone('sine', kick.from, kick.to, kick.decay, 1), tone('triangle', 900, 200, 0.02, kick.click * 0.5)],
        'drums',
      )
    case 'snare':
      return track(
        [
          hiss('bandpass', snare.filter, snare.decay, 0.9),
          tone('triangle', snare.tone, snare.tone * 0.8, 0.12, snare.body),
        ],
        'drums',
      )
    case 'clap':
      return track(
        [0, 0.012, 0.024, 0.036].map((dt, i) => hiss('bandpass', 1500, i === 3 ? 0.18 : 0.03, 0.7, t + dt)),
        'drums',
      )
    case 'rim':
      return track([tone('square', 1700, 1600, 0.03, 0.3), hiss('highpass', 3000, 0.02, 0.3)], 'drums')
    case 'closedHat':
      return track([hiss('highpass', hat.filter, hat.closed, hat.level)], 'drums')
    case 'openHat':
      return track([hiss('highpass', hat.filter, hat.open, hat.level)], 'drums')
    case 'ride':
      return track([hiss('bandpass', 5500, 0.7, 0.25), tone('sine', 3200, 3100, 0.5, 0.05)], 'drums')
    case 'crash':
      return track([hiss('highpass', 4000, 1.4, 0.45)], 'drums')
    case 'tom':
      return track([tone('sine', tom.from, tom.to, tom.decay, 0.9)], 'drums')
  }
}
