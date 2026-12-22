import { burst, freq, type Voice } from './voiceKit'

// A tonewheel organ: one oscillator at the pitch of the 16' drawbar, with the nine drawbars as the harmonics of it that
// fall on their footages, plus the click of the key and a light rotary speaker (amplitude and pitch from one LFO).
export interface OrganSpec {
  kind: 'organ'
  // The positions, 0 to 8, of the drawbars 16', 5 1/3', 8', 4', 2 2/3', 2', 1 3/5', 1 1/3' and 1'.
  drawbars: number[]
  // The level of the click of the key against the note.
  click: number
  rotary: { rate: number; amplitude: number; vibrato: number }
  level: number
}

// The harmonic of the 16' pitch each drawbar sounds.
export const DRAWBAR_HARMONICS = [1, 3, 2, 4, 6, 8, 10, 12, 16]

// Each position is 3 dB under the next, 8 being full.
const drawbarGain = (position: number) => (position <= 0 ? 0 : 10 ** ((-(8 - Math.min(position, 8)) * 3) / 20))

export function drawbarSpectrum(drawbars: number[]) {
  const imag = new Float32Array(DRAWBAR_HARMONICS[DRAWBAR_HARMONICS.length - 1] + 1)
  drawbars.forEach((position, i) => {
    imag[DRAWBAR_HARMONICS[i]] = drawbarGain(position)
  })
  return { real: new Float32Array(imag.length), imag }
}

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>()

function waveOf(ctx: BaseAudioContext, drawbars: number[]) {
  let byKey = waves.get(ctx)
  if (!byKey) waves.set(ctx, (byKey = new Map()))
  const key = drawbars.join('')
  let wave = byKey.get(key)
  if (!wave) {
    const { real, imag } = drawbarSpectrum(drawbars)
    byKey.set(key, (wave = ctx.createPeriodicWave(real, imag)))
  }
  return wave
}

export function playOrgan(spec: OrganSpec, voice: Voice): AudioScheduledSourceNode[] {
  const { ctx, input, out, peak, midi, start, end, release } = voice
  const stop = end + release * 2
  const osc = ctx.createOscillator()
  osc.setPeriodicWave(waveOf(ctx, spec.drawbars))
  osc.frequency.value = freq(midi) / 2
  voice.vibrato?.connect(osc.detune)
  const amp = ctx.createGain()
  amp.gain.value = spec.level * (1 - spec.rotary.amplitude / 2)
  const lfo = ctx.createOscillator()
  lfo.type = 'sine'
  lfo.frequency.value = spec.rotary.rate
  const swell = ctx.createGain()
  swell.gain.value = (spec.level * spec.rotary.amplitude) / 2
  const sway = ctx.createGain()
  sway.gain.value = spec.rotary.vibrato
  lfo.connect(swell).connect(amp.gain)
  lfo.connect(sway).connect(osc.detune)
  osc.connect(amp).connect(input)
  osc.start(start)
  osc.stop(stop)
  lfo.start(start)
  lfo.stop(stop)
  const click = burst(voice, out, {
    type: 'highpass',
    hz: 2200,
    gain: spec.click * peak,
    t60: 0.012,
    offset: midi * 0.011,
  })
  return [osc, lfo, click]
}
