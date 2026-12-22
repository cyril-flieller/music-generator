import { burst, clamp01, freq, noiseBuffer, tau, type Voice } from './voiceKit'

// A double reed in the manner of a bombarde: a narrow pulse (the reed shuts for a short share of every period) with a
// conical-bore rolloff, two reeds a few cents apart, a pair of formants for the nasal color, a scoop of pitch at the
// attack and a steady breath.
export interface ReedSpec {
  kind: 'reed'
  // The share of the period the reed is open: a small one is thin and nasal, and puts a null on the harmonic 1/duty.
  duty: number
  // The rolloff of the harmonics, as an exponent on their number.
  tilt: number
  formants: { hz: number; q: number; db: number }[]
  // Cents between the two reeds.
  beat: number
  // The pitch the attack starts under, and the seconds it takes to arrive.
  scoop: { cents: number; time: number }
  // The level of the breath against the reed.
  breath: number
  level: number
}

const HARMONICS = 48

export function reedSpectrum(spec: ReedSpec) {
  const imag = new Float32Array(HARMONICS + 1)
  for (let n = 1; n <= HARMONICS; n++) imag[n] = Math.abs(Math.sin(Math.PI * n * spec.duty)) / n ** spec.tilt
  return { real: new Float32Array(imag.length), imag }
}

const waves = new WeakMap<BaseAudioContext, Map<ReedSpec, PeriodicWave>>()

function waveOf(ctx: BaseAudioContext, spec: ReedSpec) {
  let bySpec = waves.get(ctx)
  if (!bySpec) waves.set(ctx, (bySpec = new Map()))
  let wave = bySpec.get(spec)
  if (!wave) {
    const { real, imag } = reedSpectrum(spec)
    bySpec.set(spec, (wave = ctx.createPeriodicWave(real, imag)))
  }
  return wave
}

export function playReed(spec: ReedSpec, voice: Voice): AudioScheduledSourceNode[] {
  const { ctx, input, midi, start, end, release, velocity } = voice
  const stop = end + release * 2
  const wave = waveOf(ctx, spec)
  const formants = spec.formants.map((formant) => {
    const f = ctx.createBiquadFilter()
    f.type = 'peaking'
    f.frequency.value = formant.hz
    f.Q.value = formant.q
    f.gain.value = formant.db
    return f
  })
  for (let i = 1; i < formants.length; i++) formants[i - 1].connect(formants[i])
  const body = ctx.createGain()
  body.gain.value = spec.level
  const tail = formants[formants.length - 1] ?? body
  if (formants.length > 0) body.connect(formants[0])
  tail.connect(input)
  const sources: AudioScheduledSourceNode[] = []
  for (const side of [-1, 1]) {
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(wave)
    osc.frequency.value = freq(midi)
    osc.detune.setValueAtTime(-spec.scoop.cents + (side * spec.beat) / 2, start)
    osc.detune.setTargetAtTime((side * spec.beat) / 2, start, tau(spec.scoop.time * 2))
    voice.vibrato?.connect(osc.detune)
    const half = ctx.createGain()
    half.gain.value = 0.5
    osc.connect(half).connect(body)
    osc.start(start)
    osc.stop(stop)
    sources.push(osc)
  }
  const breath = ctx.createBufferSource()
  breath.buffer = noiseBuffer(ctx)
  breath.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = Math.min(3200, 6 * freq(midi))
  band.Q.value = 0.8
  const air = ctx.createGain()
  const steady = spec.breath * spec.level * (0.6 + 0.4 * clamp01(velocity))
  air.gain.setValueAtTime(steady * 3, start)
  air.gain.setTargetAtTime(steady, start, 0.03)
  breath.connect(band).connect(air).connect(input)
  breath.start(start, (midi * 0.017) % 0.5)
  breath.stop(stop)
  sources.push(breath)
  sources.push(
    burst(voice, input, { type: 'bandpass', hz: 2400, q: 1.2, gain: spec.level * 0.5, t60: 0.03, offset: 0.2 }),
  )
  return sources
}
