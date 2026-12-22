import { clamp01, freq, tau, type Voice } from './voiceKit'

// Pairs of two operators in the manner of a DX electric piano: a sine modulator bends the pitch of a sine carrier, and
// the index of the modulation falls while the note rings, so the attack is bright and the tone settles.
export interface FmPair {
  carrier: { ratio: number; gain: number; t60: number }
  mod: { ratio: number; index: number; floor: number; t60: number }
}

export interface FmSpec {
  kind: 'fm'
  pairs: FmPair[]
  // How much of the index a soft touch loses: 0 plays every velocity the same, 1 has no modulation at velocity 0.
  sensitivity: number
  // How fast the index falls with the pitch, as an exponent on the distance from middle C.
  keyScale: number
  // The level of the sum of the carriers.
  level: number
}

const MODULATOR_LIMIT = 0.4

export function fmPair(spec: FmSpec, pair: FmPair, midi: number, velocity: number, sampleRate: number) {
  const f = freq(midi)
  const touch = 1 - spec.sensitivity + spec.sensitivity * clamp01(velocity)
  const key = Math.min(1, (freq(60) / f) ** spec.keyScale)
  const modHz = f * pair.mod.ratio
  // A modulator past the band of the context would fold back, so it is left out there.
  const index = modHz > MODULATOR_LIMIT * sampleRate ? 0 : pair.mod.index * touch * key
  return { carrierHz: f * pair.carrier.ratio, modHz, index, deviation: index * modHz }
}

export function playFm(spec: FmSpec, voice: Voice): AudioScheduledSourceNode[] {
  const { ctx, input, midi, start, end, release, velocity } = voice
  const total = spec.pairs.reduce((s, p) => s + p.carrier.gain, 0)
  const stop = end + release * 2
  const sources: AudioScheduledSourceNode[] = []
  for (const pair of spec.pairs) {
    const { carrierHz, modHz, index, deviation } = fmPair(spec, pair, midi, velocity, ctx.sampleRate)
    const carrier = ctx.createOscillator()
    carrier.type = 'sine'
    carrier.frequency.value = carrierHz
    voice.vibrato?.connect(carrier.detune)
    const amp = ctx.createGain()
    amp.gain.setValueAtTime((spec.level * pair.carrier.gain) / total, start)
    amp.gain.setTargetAtTime(0, start, tau(pair.carrier.t60))
    carrier.connect(amp).connect(input)
    carrier.start(start)
    carrier.stop(stop)
    sources.push(carrier)
    if (index === 0) continue
    const modulator = ctx.createOscillator()
    modulator.type = 'sine'
    modulator.frequency.value = modHz
    const swing = ctx.createGain()
    swing.gain.setValueAtTime(deviation, start)
    swing.gain.setTargetAtTime(deviation * pair.mod.floor, start, tau(pair.mod.t60))
    modulator.connect(swing).connect(carrier.frequency)
    modulator.start(start)
    modulator.stop(stop)
    sources.push(modulator)
  }
  return sources
}
