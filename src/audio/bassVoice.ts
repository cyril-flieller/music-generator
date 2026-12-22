import { burst, clamp01, freq, tau, type Voice } from './voiceKit'
import type { Instrument } from './instruments'

// The oscillators of the instrument with what a bass player does around the note: a slide into the pitch, a thumb under
// it, a pop over it, a vowel that opens on the attack.
export interface BassSpec {
  kind: 'bass'
  // The note starts this many cents away and arrives in `time` seconds.
  glide?: { cents: number; time: number }
  // A sine at the pitch of the note that falls from `drop` octaves above it.
  thump?: { gain: number; drop: number; t60: number }
  // Filtered noise at the start, louder the harder the note.
  pop?: { hz: number; q: number; gain: number; t60: number }
  // A bandpass beside the dry sound, swept from `from` to `to` Hz in `time` seconds.
  mwah?: { from: number; to: number; time: number; q: number; mix: number }
}

export function playBass(spec: BassSpec, inst: Instrument, voice: Voice): AudioScheduledSourceNode[] {
  const { ctx, input, out, peak, midi, start, end, release, velocity } = voice
  const stop = end + release * 2
  const v = clamp01(velocity)
  let target = input
  if (spec.mwah) {
    const { from, to, time, q, mix } = spec.mwah
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.setValueAtTime(from, start)
    band.frequency.setTargetAtTime(to, start, tau(time))
    const send = ctx.createGain()
    send.gain.value = mix
    const sum = ctx.createGain()
    sum.connect(input)
    sum.connect(band).connect(send).connect(input)
    target = sum
  }
  const total = inst.oscs.reduce((s, o) => s + o.gain, 0)
  const sources: AudioScheduledSourceNode[] = inst.oscs.map((o) => {
    const osc = ctx.createOscillator()
    osc.type = o.type
    osc.frequency.value = freq(midi) * o.ratio
    osc.detune.value = o.detune ?? 0
    if (spec.glide) {
      osc.detune.setValueAtTime((o.detune ?? 0) + spec.glide.cents, start)
      osc.detune.setTargetAtTime(o.detune ?? 0, start, tau(spec.glide.time))
    }
    voice.vibrato?.connect(osc.detune)
    const g = ctx.createGain()
    g.gain.value = o.gain / total
    osc.connect(g).connect(target)
    osc.start(start)
    osc.stop(stop)
    return osc
  })
  if (spec.thump) {
    const { gain, drop, t60 } = spec.thump
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq(midi) * 2 ** drop, start)
    osc.frequency.setTargetAtTime(freq(midi), start, 0.012)
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(gain * peak, start)
    amp.gain.setTargetAtTime(0, start, tau(t60))
    osc.connect(amp).connect(out)
    osc.start(start)
    osc.stop(start + t60 * 1.5 + 0.05)
    sources.push(osc)
  }
  if (spec.pop) {
    const { hz, q, gain, t60 } = spec.pop
    sources.push(burst(voice, out, { type: 'bandpass', hz, q, gain: gain * peak * v * v, t60, offset: midi * 0.019 }))
  }
  return sources
}
