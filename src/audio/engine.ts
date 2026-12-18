import type { Instrument } from './instruments'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let active: { stop: () => void }[] = []

export function context(): { ctx: AudioContext; master: GainNode } {
  if (!ctx || !master) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.6
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, master }
}

export const audioTime = () => context().ctx.currentTime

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

export function note(midi: number, start: number, duration: number, level: number, inst: Instrument) {
  const { ctx, master } = context()
  const end = start + duration
  const attack = Math.min(inst.attack, duration * 0.3)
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
    f.frequency.setValueAtTime(inst.filter + (inst.filterEnv ?? 0), start)
    if (inst.filterEnv) f.frequency.setTargetAtTime(inst.filter, start, Math.max(inst.decay / 3, 0.005))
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
  const extra: OscillatorNode[] = []
  if (inst.vibrato) {
    const lfo = ctx.createOscillator()
    lfo.frequency.value = inst.vibrato.rate
    lfoGain = ctx.createGain()
    lfoGain.gain.setValueAtTime(0, start)
    lfoGain.gain.linearRampToValueAtTime(inst.vibrato.depth, start + Math.min(0.3, duration * 0.5))
    lfo.connect(lfoGain)
    lfo.start(start)
    lfo.stop(end + release * 2)
    extra.push(lfo)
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
  const entry = { stop: () => [...oscs, ...extra].forEach((o) => o.stop()) }
  active.push(entry)
  oscs[0].onended = () => {
    active = active.filter((a) => a !== entry)
  }
}

export function stopAll() {
  active.forEach((a) => {
    try {
      a.stop()
    } catch {
      // already stopped
    }
  })
  active = []
}

export function track(nodes: AudioScheduledSourceNode[]) {
  const entry = { stop: () => nodes.forEach((n) => n.stop()) }
  active.push(entry)
  nodes[0].onended = () => {
    active = active.filter((a) => a !== entry)
  }
}
