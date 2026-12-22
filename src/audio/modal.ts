import { burst, clamp01, freq, tau, type Voice } from './voiceKit'

// A struck body as a bank of decaying sines, one per mode, each with its own ratio to the note and its own decay.
export interface ModalPartial {
  ratio: number
  gain: number
  // Seconds for the mode to fall by 60 dB.
  t60: number
  // A second mode this many Hz above, of the same strength: the shimmer of a doubled mode.
  beat?: number
}

export interface ModalSpec {
  kind: 'modal'
  partials: ModalPartial[]
  // How much a soft touch moves the energy down to the low modes: the gain of a mode is the velocity raised to this times
  // its octaves above the lowest one.
  tilt: number
  // How much faster a note dies as it climbs, as an exponent on the distance from middle C.
  decayKey: number
  // The level of the sum of the modes.
  level: number
  // The knock of the hammer or the tine: a short burst of filtered noise.
  tick?: { hz: number; q: number; gain: number; t60: number }
}

const LIMIT = 16000

export function modalPartials(spec: ModalSpec, midi: number, velocity: number, sampleRate: number) {
  const f = freq(midi)
  const lowest = Math.min(...spec.partials.map((p) => p.ratio))
  const decay = Math.min(Math.max((freq(60) / f) ** spec.decayKey, 0.4), 2.5)
  const modes: { hz: number; gain: number; t60: number }[] = []
  for (const p of spec.partials) {
    const hz = f * p.ratio
    if (hz > Math.min(LIMIT, 0.45 * sampleRate)) continue
    const tilt = clamp01(velocity) ** (spec.tilt * Math.max(Math.log2(p.ratio / lowest), 0))
    const gain = p.gain * tilt
    const t60 = p.t60 * decay
    if (p.beat) modes.push({ hz, gain: gain / Math.SQRT2, t60 }, { hz: hz + p.beat, gain: gain / Math.SQRT2, t60 })
    else modes.push({ hz, gain, t60 })
  }
  // A soft touch moves the energy to the low modes and does not take it away: the level follows the velocity alone.
  const energy = Math.sqrt(modes.reduce((s, m) => s + m.gain ** 2, 0))
  return modes.map((m) => ({ ...m, gain: (m.gain * spec.level) / (energy || 1) }))
}

export function playModal(spec: ModalSpec, voice: Voice): AudioScheduledSourceNode[] {
  const { ctx, input, midi, start, end, release, velocity } = voice
  const stop = end + release * 2
  const sources: AudioScheduledSourceNode[] = []
  for (const mode of modalPartials(spec, midi, velocity, ctx.sampleRate)) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = mode.hz
    voice.vibrato?.connect(osc.detune)
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(mode.gain, start)
    amp.gain.setTargetAtTime(0, start, tau(mode.t60))
    osc.connect(amp).connect(input)
    osc.start(start)
    osc.stop(stop)
    sources.push(osc)
  }
  if (spec.tick) {
    const { hz, q, gain, t60 } = spec.tick
    sources.push(
      burst(voice, input, {
        type: 'bandpass',
        hz,
        q,
        gain: gain * spec.level * velocity ** 0.5,
        t60,
        offset: midi * 0.013,
      }),
    )
  }
  return sources
}
