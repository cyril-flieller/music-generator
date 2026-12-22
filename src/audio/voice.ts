import type { Bus } from './fx'
import { context } from './graph'
import type { Instrument } from './instruments'
import { pluckBuffer } from './pluck'

let active: { bus: Bus; stop: () => void }[] = []

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

const curves = new Map<number, Float32Array<ArrayBuffer>>()

function driveCurve(amount: number) {
  let curve = curves.get(amount)
  if (!curve) {
    curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1
      curve[i] = Math.tanh(x * amount) / Math.tanh(amount)
    }
    curves.set(amount, curve)
  }
  return curve
}

export function note(
  midi: number,
  start: number,
  duration: number,
  level: number,
  inst: Instrument,
  bus: Bus = 'chords',
) {
  const { ctx, master } = context(bus)
  const end = start + duration
  const attack = Math.min(Math.max(inst.attack, bus === 'bass' ? (inst.string ? 0.004 : 0.012) : 0), duration * 0.3)
  const release = Math.max(Math.min(inst.release, duration * 0.3), 0.01)
  const releaseStart = end - release

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(level, start + attack)
  gain.gain.setTargetAtTime(level * inst.sustain, start + attack, Math.max(inst.decay / 3, 0.005))
  gain.gain.setTargetAtTime(0, releaseStart, release / 3)

  const stages = Array.from({ length: inst.poles === 4 ? 2 : 1 }, () => {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    if (inst.resonance !== undefined) f.Q.value = inst.resonance
    const track = inst.keyTrack ? (freq(midi) / freq(60)) ** inst.keyTrack : 1
    const cutoff = (hz: number) => Math.min(hz * track, 18000)
    f.frequency.setValueAtTime(cutoff(inst.filter + (inst.filterEnv ?? 0)), start)
    if (inst.filterEnv)
      f.frequency.setTargetAtTime(cutoff(inst.filter), start, Math.max((inst.filterDecay ?? inst.decay) / 3, 0.005))
    return f
  })
  for (let k = 1; k < stages.length; k++) stages[k - 1].connect(stages[k])
  stages[stages.length - 1].connect(gain).connect(master)
  let filter: AudioNode = stages[0]
  if (inst.drive) {
    const shaper = ctx.createWaveShaper()
    shaper.curve = driveCurve(inst.drive)
    shaper.connect(stages[0])
    filter = shaper
  }
  let lfoGain: GainNode | null = null
  const lfos: OscillatorNode[] = []
  if (inst.vibrato) {
    const lfo = ctx.createOscillator()
    lfo.frequency.value = inst.vibrato.rate
    lfoGain = ctx.createGain()
    lfoGain.gain.setValueAtTime(0, start)
    lfoGain.gain.linearRampToValueAtTime(inst.vibrato.depth, start + Math.min(0.3, duration * 0.5))
    lfo.connect(lfoGain)
    lfo.start(start)
    lfo.stop(end + release * 2)
    lfos.push(lfo)
  }
  if (inst.string) {
    const source = ctx.createBufferSource()
    source.buffer = pluckBuffer(ctx, inst.string, midi)
    source.connect(filter)
    source.start(start)
    source.stop(end + release * 2)
    track([source], bus)
    return
  }
  const total = inst.oscs.reduce((s, o) => s + o.gain, 0)
  const oscs = inst.oscs.map((o) => {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = o.type
    osc.frequency.value = freq(midi) * o.ratio
    osc.detune.value = o.detune ?? 0
    if (lfoGain) lfoGain.connect(osc.detune)
    g.gain.value = o.gain / total
    osc.connect(g).connect(filter)
    osc.start(start)
    osc.stop(end + release * 2)
    return osc
  })
  track([...oscs, ...lfos], bus)
}

export function stopAll(buses?: Bus[]) {
  const stopping = buses ? active.filter((a) => buses.includes(a.bus)) : active
  stopping.forEach((a) => a.stop())
  active = active.filter((a) => !stopping.includes(a))
}

export function track(nodes: AudioScheduledSourceNode[], bus: Bus = 'chords') {
  const entry = {
    bus,
    stop: () =>
      nodes.forEach((n) => {
        try {
          n.stop()
        } catch {
          // already stopped
        }
      }),
  }
  active.push(entry)
  let ended = 0
  nodes.forEach((n) => {
    n.onended = () => {
      if (++ended === nodes.length) active = active.filter((a) => a !== entry)
    }
  })
}
