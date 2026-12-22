import type { Bus } from './fx'
import { ownsDecay, playEngine } from './engines'
import { context } from './graph'
import type { Instrument } from './instruments'
import { pluckBuffer } from './pluck'
import { engage } from './ringing'
import { bufferFor, type SampleHit } from './samples'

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

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)

// Plucks and keys change their color with how hard they are played, pads and organs hardly do.
export function touch(inst: Instrument) {
  const percussive = 1 - clamp01(inst.sustain)
  return {
    filter: inst.velocityFilter ?? 0.1 + 0.9 * percussive,
    attack: inst.velocityAttack ?? percussive,
  }
}

// `level` is the mix gain of the note, `velocity` how hard it is played: it scales the gain and the timbre.
export function note(
  midi: number,
  start: number,
  duration: number,
  level: number,
  inst: Instrument,
  bus: Bus = 'chords',
  velocity = 1,
) {
  const { ctx, master } = context(bus)
  const end = start + duration
  const hit = inst.sample ? bufferFor(inst.sample, midi, velocity) : null
  if (hit) {
    sampled(ctx, master, hit, start, end, level * velocity, Math.max(Math.min(inst.release, duration * 0.3), 0.01), bus)
    return
  }
  const soft = 1 - clamp01(velocity)
  const feel = touch(inst)
  const attack = Math.min(
    Math.max(inst.attack * (1 + feel.attack * soft), bus === 'bass' ? (inst.string ? 0.004 : 0.002) : 0),
    duration * 0.3,
  )
  const ring = inst.string?.letRing
  const release = ring ?? Math.max(Math.min(inst.release, duration * 0.3), 0.01)
  const releaseStart = ring ? end : end - release

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  const peak = level * velocity
  gain.gain.linearRampToValueAtTime(peak, start + attack)
  gain.gain.setTargetAtTime(
    peak * (inst.engine && ownsDecay(inst.engine) ? 1 : inst.sustain),
    start + attack,
    Math.max(inst.decay / 3, 0.005),
  )
  gain.gain.setTargetAtTime(0, releaseStart, release / 3)

  const stages = Array.from({ length: inst.poles === 4 ? 2 : 1 }, () => {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    if (inst.resonance !== undefined) f.Q.value = inst.resonance
    const track = inst.keyTrack ? (freq(midi) / freq(60)) ** inst.keyTrack : 1
    const dark = inst.string ? 1 : 2 ** (-feel.filter * soft)
    const cutoff = (hz: number) => Math.min(hz * track * dark, 18000)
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
  if (inst.engine) {
    const voice = { ctx, input: filter, out: master, peak, vibrato: lfoGain, midi, start, end, release, velocity }
    track([...playEngine(inst.engine, inst, voice), ...lfos], bus)
    return
  }
  if (inst.string) {
    const source = ctx.createBufferSource()
    source.buffer = pluckBuffer(ctx, inst.string, midi, velocity)
    source.connect(filter)
    source.start(start)
    source.stop(end + release * 2)
    track([source], bus)
    if (ring)
      engage(
        inst.string,
        {
          midi,
          start,
          until: end + release * 2,
          damp: (at) => gain.gain.setTargetAtTime(0, Math.max(at, start), 0.012),
        },
        inst.string.voices ?? 6,
      )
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

// The recording rings out by itself, so the only envelope is a short fade in against a click and the release at the end.
// A looped one holds its steady part for as long as the note lasts.
function sampled(
  ctx: AudioContext,
  master: AudioNode,
  hit: SampleHit,
  start: number,
  end: number,
  level: number,
  release: number,
  bus: Bus,
) {
  const peak = level * hit.gain
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + 0.002)
  gain.gain.setValueAtTime(peak, end - release)
  gain.gain.setTargetAtTime(0, end - release, release / 3)
  const source = ctx.createBufferSource()
  source.buffer = hit.buffer
  source.playbackRate.value = hit.rate
  if (hit.loop) {
    source.loop = true
    source.loopStart = hit.loop.start
    source.loopEnd = hit.loop.end
  }
  source.connect(gain).connect(master)
  source.start(start)
  source.stop(end + release * 2)
  track([source], bus)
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
