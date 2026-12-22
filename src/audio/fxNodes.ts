import { seededRng } from '../theory/random'
import { DIVISION_BEATS, type FxParams, type FxSlot, type FxType, type ReverbSpace } from './fx'

export interface FxEnv {
  bpm: () => number
  space: (space: ReverbSpace) => AudioNode
}

export interface FxNode {
  in: AudioNode
  out: AudioNode
  set: (params: FxSlot['params'], t: number) => void
  // Only the reverb tap has a gate: the channel scales the send with the fader and the mute, since the tap sits before them.
  gate?: (gain: number, t: number, tc: number) => void
  dispose: () => void
}

export const SMOOTH = 0.02

const applied = new WeakMap<AudioParam, number>()

// A time constant of 0 writes the value at once. A value the param already holds is not written again.
export function setParam(param: AudioParam, value: number, t: number, tc = SMOOTH) {
  if (applied.get(param) === value) return
  applied.set(param, value)
  if (tc === 0) param.value = value
  else param.setTargetAtTime(value, t, tc)
}

const dbToGain = (db: number) => 10 ** (db / 20)

let driveCurve: Float32Array<ArrayBuffer> | null = null

function tanhCurve() {
  if (!driveCurve) {
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 3) / Math.tanh(3)
    driveCurve = curve
  }
  return driveCurve
}

interface Space {
  seconds: number
  seed: number
  // Silence before the first reflection, in seconds.
  preDelay: number
  // Reflection times after the pre-delay per channel, in seconds, with their gains.
  early: { left: number[]; right: number[]; gains: number[] }
  // Rise of the diffuse tail, in seconds.
  attack: number
  // Crossovers between the low, mid and high bands of the tail, in Hz.
  split: [number, number]
  // Decay time of the mid and high bands as a share of the low band, which reaches -60 dB at `seconds`.
  decayShare: [number, number]
  // RMS of the previous white-noise impulse of this space, so the wet level stays where it was.
  rms: number
}

const SPACES: Record<ReverbSpace, Space> = {
  room: {
    seconds: 0.7,
    seed: 0x5eed01,
    preDelay: 0.008,
    early: {
      left: [0, 0.0053, 0.0117, 0.0191, 0.0279],
      right: [0.0019, 0.0071, 0.0143, 0.0233, 0.0311],
      gains: [1, 0.7, 0.55, 0.4, 0.3],
    },
    attack: 0.006,
    split: [500, 3000],
    decayShare: [0.75, 0.4],
    rms: 0.236,
  },
  hall: {
    seconds: 2.4,
    seed: 0x5eed02,
    preDelay: 0.025,
    early: {
      left: [0, 0.0091, 0.0197, 0.0313, 0.0469, 0.0631],
      right: [0.0037, 0.0133, 0.0269, 0.0407, 0.0553, 0.0719],
      gains: [0.9, 0.8, 0.65, 0.55, 0.4, 0.3],
    },
    attack: 0.04,
    split: [400, 2500],
    decayShare: [0.6, 0.25],
    rms: 0.218,
  },
  plate: {
    seconds: 1.6,
    seed: 0x5eed03,
    preDelay: 0.003,
    early: { left: [], right: [], gains: [] },
    attack: 0.003,
    split: [800, 5000],
    decayShare: [0.9, 0.6],
    rms: 0.258,
  },
}

// A tap is a single sample, so it takes a height well above the noise to be heard as a reflection.
const EARLY_LEVEL = 5

const LN_1000 = Math.log(1000)

// Pre-delay, a few early reflections and a diffuse tail whose highs die faster than its lows. The noise is seeded per
// space and channel, so every render of a space is the same.
export function impulse(ctx: AudioContext, space: ReverbSpace) {
  const { sampleRate } = ctx
  const spec = SPACES[space]
  const length = Math.floor(sampleRate * spec.seconds)
  const start = Math.floor(sampleRate * spec.preDelay)
  const decaySeconds = spec.seconds - spec.preDelay
  const buffer = ctx.createBuffer(2, length, sampleRate)
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate)
  const [lowPole, midPole] = spec.split.map(pole)
  const [midShare, highShare] = spec.decayShare
  const rate = (share: number) => LN_1000 / (decaySeconds * share * sampleRate)
  const [lowRate, midRate, highRate] = [rate(1), rate(midShare), rate(highShare)]
  const attack = 1 / (spec.attack * sampleRate)
  const channels = [spec.early.left, spec.early.right]
  let sum = 0
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    const rng = seededRng(spec.seed + c * 0x3c6ef372)
    const taps = channels[c]
    let low = 0
    let mid = 0
    let weight = 0
    const shape = new Float64Array(length)
    for (let i = start; i < length; i++) {
      const n = i - start
      const noise = rng() * 2 - 1
      low += lowPole * (noise - low)
      mid += midPole * (noise - mid)
      const rise = 1 - Math.exp(-n * attack)
      const envelope = Math.exp(-n * lowRate) * rise
      data[i] =
        low * envelope + (mid - low) * Math.exp(-n * midRate) * rise + (noise - mid) * Math.exp(-n * highRate) * rise
      shape[i] = envelope
      weight += envelope
    }
    taps.forEach((time, k) => {
      const at = start + Math.round(time * sampleRate)
      if (at < length) data[at] += (rng() < 0.5 ? -1 : 1) * spec.early.gains[k] * EARLY_LEVEL
    })
    // The tail is zero mean on average only: take the rest out along its own envelope, which keeps the pre-delay silent.
    let total = 0
    for (let i = 0; i < length; i++) total += data[i]
    const offset = total / weight
    for (let i = start; i < length; i++) {
      data[i] -= offset * shape[i]
      sum += data[i] * data[i]
    }
  }
  const scale = spec.rms / Math.sqrt(sum / (2 * length))
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) data[i] *= scale
  }
  return buffer
}

// The spaces that have a measured impulse, as the sample bank that holds it. The others stay procedural.
export const MEASURED_SPACES: Partial<Record<ReverbSpace, string>> = { hall: 'ir/hall' }

export interface Measured {
  buffer: AudioBuffer
  // A trim on the wet level, so the measured space sits where the procedural one sat.
  trim: number
}

export interface SpaceNode {
  input: GainNode
  source: () => 'procedural' | 'measured'
  // Brings the measured impulse in: a second convolver takes it while it hears nothing, then the input moves over to it
  // across CROSSFADE seconds and the procedural one is let go once its tail is out. The measured impulse is not replaced.
  use: (measured: Measured) => void
}

// How long the procedural and the measured impulse overlap on the input, in seconds, and how long the procedural one is
// kept after that to ring out.
export const CROSSFADE = 0.12
export const RING = 3

// The convolver of a space on a shared input. It starts on the procedural impulse, or on the measured one when it is
// already there.
export function createSpace(
  ctx: AudioContext,
  name: ReverbSpace,
  out: AudioNode,
  measured?: Measured | null,
): SpaceNode {
  const input = ctx.createGain()
  if (!MEASURED_SPACES[name]) {
    const convolver = ctx.createConvolver()
    convolver.buffer = impulse(ctx, name)
    input.connect(convolver).connect(out)
    return { input, source: () => 'procedural', use: () => {} }
  }
  let source: 'procedural' | 'measured' = measured ? 'measured' : 'procedural'
  // The gain sits before the convolver: the old one stops taking input and rings out by itself, with nothing cut.
  const branch = (buffer: AudioBuffer, level: number) => {
    const gain = ctx.createGain()
    gain.gain.value = level
    const convolver = ctx.createConvolver()
    convolver.buffer = buffer
    input.connect(gain).connect(convolver).connect(out)
    return { convolver, gain }
  }
  let current = measured ? branch(measured.buffer, measured.trim) : branch(impulse(ctx, name), 1)
  return {
    input,
    source: () => source,
    use: (next) => {
      if (source === 'measured') return
      source = 'measured'
      const old = current
      current = branch(next.buffer, 0)
      const t = ctx.currentTime
      old.gain.gain.cancelScheduledValues(t)
      old.gain.gain.setValueAtTime(old.gain.gain.value, t)
      old.gain.gain.linearRampToValueAtTime(0, t + CROSSFADE)
      current.gain.gain.setValueAtTime(0, t)
      current.gain.gain.linearRampToValueAtTime(next.trim, t + CROSSFADE)
      setTimeout(
        () => {
          old.gain.disconnect()
          old.convolver.disconnect()
        },
        (CROSSFADE + RING) * 1000,
      )
    },
  }
}

interface Built<T extends FxType> {
  in: AudioNode
  out: AudioNode
  nodes: AudioNode[]
  lfos?: OscillatorNode[]
  apply: (p: FxParams[T], t: number, tc: number) => void
  gate?: FxNode['gate']
}

function lfo(ctx: AudioContext) {
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.start()
  return osc
}

function compressor(ctx: AudioContext): Built<'compressor'> {
  const node = ctx.createDynamicsCompressor()
  node.knee.value = 12
  // Web Audio compressors already add their own make-up gain, so none is added here.
  return {
    in: node,
    out: node,
    nodes: [node],
    apply: (p, t, tc) => {
      setParam(node.threshold, p.threshold, t, tc)
      setParam(node.ratio, p.ratio, t, tc)
      setParam(node.attack, p.attack / 1000, t, tc)
      setParam(node.release, p.release / 1000, t, tc)
    },
  }
}

function drive(ctx: AudioContext): Built<'drive'> {
  const pre = ctx.createGain()
  const shaper = ctx.createWaveShaper()
  shaper.curve = tanhCurve()
  shaper.oversample = '2x'
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 0.5
  const post = ctx.createGain()
  pre.connect(shaper).connect(tone).connect(post)
  return {
    in: pre,
    out: post,
    nodes: [pre, shaper, tone, post],
    apply: (p, t, tc) => {
      setParam(pre.gain, 1 + p.drive * 19, t, tc)
      setParam(tone.frequency, p.tone, t, tc)
      setParam(post.gain, dbToGain(p.level) * (1 - p.drive * 0.45), t, tc)
    },
  }
}

function chorus(ctx: AudioContext): Built<'chorus'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const delay = ctx.createDelay(0.05)
  delay.delayTime.value = 0.018
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  const wet = ctx.createGain()
  osc.connect(depth).connect(delay.delayTime)
  input.connect(out)
  input.connect(delay).connect(wet).connect(out)
  return {
    in: input,
    out,
    nodes: [input, out, delay, depth, wet],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth * 0.006, t, tc)
      setParam(wet.gain, p.mix * 0.8, t, tc)
      setParam(out.gain, 1 / (1 + p.mix * 0.5), t, tc)
    },
  }
}

function delay(ctx: AudioContext, env: FxEnv): Built<'delay'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const line = ctx.createDelay(2)
  const feedback = ctx.createGain()
  const darken = ctx.createBiquadFilter()
  darken.type = 'lowpass'
  const wet = ctx.createGain()
  input.connect(out)
  input.connect(line).connect(darken).connect(feedback).connect(line)
  darken.connect(wet).connect(out)
  return {
    in: input,
    out,
    nodes: [input, out, line, feedback, darken, wet],
    apply: (p, t, tc) => {
      setParam(line.delayTime, Math.min(2, (60 / env.bpm()) * DIVISION_BEATS[p.division]), t, tc)
      setParam(feedback.gain, p.feedback, t, tc)
      setParam(darken.frequency, p.tone, t, tc)
      setParam(wet.gain, p.mix, t, tc)
    },
  }
}

function filter(ctx: AudioContext): Built<'filter'> {
  const node = ctx.createBiquadFilter()
  return {
    in: node,
    out: node,
    nodes: [node],
    apply: (p, t, tc) => {
      node.type = p.mode
      setParam(node.frequency, p.frequency, t, tc)
      setParam(node.Q, p.resonance, t, tc)
    },
  }
}

function tremolo(ctx: AudioContext): Built<'tremolo'> {
  const amp = ctx.createGain()
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  osc.connect(depth).connect(amp.gain)
  return {
    in: amp,
    out: amp,
    nodes: [amp, depth],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth / 2, t, tc)
      setParam(amp.gain, 1 - p.depth / 2, t, tc)
    },
  }
}

function eq(ctx: AudioContext): Built<'eq'> {
  const low = ctx.createBiquadFilter()
  low.type = 'lowshelf'
  low.frequency.value = 120
  const mid = ctx.createBiquadFilter()
  mid.type = 'peaking'
  mid.Q.value = 1
  const high = ctx.createBiquadFilter()
  high.type = 'highshelf'
  high.frequency.value = 6000
  low.connect(mid).connect(high)
  return {
    in: low,
    out: high,
    nodes: [low, mid, high],
    apply: (p, t, tc) => {
      setParam(low.gain, p.low, t, tc)
      setParam(mid.gain, p.mid, t, tc)
      setParam(mid.frequency, p.midFreq, t, tc)
      setParam(high.gain, p.high, t, tc)
    },
  }
}

function autopan(ctx: AudioContext): Built<'autopan'> {
  const panner = ctx.createStereoPanner()
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  osc.connect(depth).connect(panner.pan)
  return {
    in: panner,
    out: panner,
    nodes: [panner, depth],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth, t, tc)
    },
  }
}

const PHASER_STAGES = [300, 600, 1200, 2400]

function phaser(ctx: AudioContext): Built<'phaser'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const wet = ctx.createGain()
  const feedback = ctx.createGain()
  // A cycle needs a DelayNode to stay audible.
  const loop = ctx.createDelay(0.01)
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  const stages = PHASER_STAGES.map((frequency) => {
    const stage = ctx.createBiquadFilter()
    stage.type = 'allpass'
    stage.frequency.value = frequency
    stage.Q.value = 0.7
    depth.connect(stage.detune)
    return stage
  })
  osc.connect(depth)
  input.connect(out)
  input.connect(stages[0])
  for (let i = 1; i < stages.length; i++) stages[i - 1].connect(stages[i])
  const last = stages[stages.length - 1]
  last.connect(wet).connect(out)
  last.connect(feedback).connect(loop).connect(stages[0])
  return {
    in: input,
    out,
    nodes: [input, out, wet, feedback, loop, depth, ...stages],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth * 1800, t, tc)
      setParam(feedback.gain, p.feedback, t, tc)
      setParam(wet.gain, p.mix, t, tc)
      setParam(out.gain, 1 / (1 + p.mix * 0.5), t, tc)
    },
  }
}

// Web Audio clamps a delay inside a feedback cycle to one render quantum, so the shortest sweep point rises with feedback.
function flanger(ctx: AudioContext): Built<'flanger'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const line = ctx.createDelay(0.02)
  line.delayTime.value = 0.005
  const feedback = ctx.createGain()
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  const wet = ctx.createGain()
  osc.connect(depth).connect(line.delayTime)
  input.connect(out)
  input.connect(line).connect(wet).connect(out)
  line.connect(feedback).connect(line)
  return {
    in: input,
    out,
    nodes: [input, out, line, feedback, depth, wet],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth * 0.004, t, tc)
      setParam(feedback.gain, p.feedback, t, tc)
      setParam(wet.gain, p.mix, t, tc)
      setParam(out.gain, 1 / (1 + p.mix * 0.5), t, tc)
    },
  }
}

function pingpong(ctx: AudioContext, env: FxEnv): Built<'pingpong'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const wet = ctx.createGain()
  const left = ctx.createDelay(2)
  const right = ctx.createDelay(2)
  const darkenLeft = ctx.createBiquadFilter()
  const darkenRight = ctx.createBiquadFilter()
  darkenLeft.type = 'lowpass'
  darkenRight.type = 'lowpass'
  const toRight = ctx.createGain()
  const toLeft = ctx.createGain()
  const panLeft = ctx.createStereoPanner()
  panLeft.pan.value = -1
  const panRight = ctx.createStereoPanner()
  panRight.pan.value = 1
  input.connect(out)
  input.connect(left)
  left.connect(darkenLeft)
  right.connect(darkenRight)
  darkenLeft.connect(toRight).connect(right)
  darkenRight.connect(toLeft).connect(left)
  darkenLeft.connect(panLeft).connect(wet)
  darkenRight.connect(panRight).connect(wet)
  wet.connect(out)
  return {
    in: input,
    out,
    nodes: [input, out, wet, left, right, darkenLeft, darkenRight, toRight, toLeft, panLeft, panRight],
    apply: (p, t, tc) => {
      const time = Math.min(2, (60 / env.bpm()) * DIVISION_BEATS[p.division])
      setParam(left.delayTime, time, t, tc)
      setParam(right.delayTime, time, t, tc)
      setParam(toRight.gain, p.feedback, t, tc)
      setParam(toLeft.gain, p.feedback, t, tc)
      setParam(darkenLeft.frequency, p.tone, t, tc)
      setParam(darkenRight.frequency, p.tone, t, tc)
      setParam(wet.gain, p.mix, t, tc)
    },
  }
}

const crushCurves = new Map<number, Float32Array<ArrayBuffer>>()

// A staircase of 2^bits steps with zero as a level, sampled eight times per step to keep the shaper interpolation on the flats.
function crushCurve(bits: number) {
  let curve = crushCurves.get(bits)
  if (!curve) {
    const half = 2 ** (bits - 1)
    curve = new Float32Array(half * 16 + 1)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.round(((i / (curve.length - 1)) * 2 - 1) * half) / half
    crushCurves.set(bits, curve)
  }
  return curve
}

function lofi(ctx: AudioContext): Built<'lofi'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const dry = ctx.createGain()
  const crush = ctx.createWaveShaper()
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 0.5
  const wet = ctx.createGain()
  input.connect(dry).connect(out)
  input.connect(crush).connect(tone).connect(wet).connect(out)
  let bits = 0
  return {
    in: input,
    out,
    nodes: [input, out, dry, crush, tone, wet],
    apply: (p, t, tc) => {
      if (p.bits !== bits) {
        bits = p.bits
        crush.curve = crushCurve(bits)
      }
      setParam(tone.frequency, p.tone, t, tc)
      setParam(dry.gain, 1 - p.mix, t, tc)
      setParam(wet.gain, p.mix, t, tc)
    },
  }
}

function wah(ctx: AudioContext): Built<'wah'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const dry = ctx.createGain()
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  const wet = ctx.createGain()
  const osc = lfo(ctx)
  const depth = ctx.createGain()
  osc.connect(depth).connect(band.detune)
  input.connect(dry).connect(out)
  input.connect(band).connect(wet).connect(out)
  return {
    in: input,
    out,
    nodes: [input, out, dry, band, wet, depth],
    lfos: [osc],
    apply: (p, t, tc) => {
      setParam(osc.frequency, p.rate, t, tc)
      setParam(depth.gain, p.depth * 1800, t, tc)
      setParam(band.frequency, p.frequency, t, tc)
      setParam(band.Q, p.resonance, t, tc)
      setParam(dry.gain, 1 - p.mix, t, tc)
      setParam(wet.gain, p.mix * 1.5, t, tc)
    },
  }
}

let absCurve: Float32Array<ArrayBuffer> | null = null

// Three points, the shaper interpolates between them linearly, which gives |x|.
const rectifyCurve = () => (absCurve ??= new Float32Array([1, 0, 1]))

// The envelope of the input moves the cutoff through `detune`. Attack and release are one smoothing lowpass, so they
// share the same speed.
function envelope(ctx: AudioContext): Built<'envelope'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const dry = ctx.createGain()
  const band = ctx.createBiquadFilter()
  const wet = ctx.createGain()
  const rectify = ctx.createWaveShaper()
  rectify.curve = rectifyCurve()
  const smooth = ctx.createBiquadFilter()
  smooth.type = 'lowpass'
  smooth.Q.value = 0.5
  const sweep = ctx.createGain()
  input.connect(dry).connect(out)
  input.connect(band).connect(wet).connect(out)
  input.connect(rectify).connect(smooth).connect(sweep).connect(band.detune)
  return {
    in: input,
    out,
    nodes: [input, out, dry, band, wet, rectify, smooth, sweep],
    apply: (p, t, tc) => {
      band.type = p.mode
      setParam(band.frequency, p.frequency, t, tc)
      setParam(band.Q, p.resonance, t, tc)
      setParam(smooth.frequency, p.response, t, tc)
      setParam(sweep.gain, (p.direction === 'down' ? -1 : 1) * p.sensitivity * 8 * p.range * 1200, t, tc)
      setParam(dry.gain, 1 - p.mix, t, tc)
      setParam(wet.gain, p.mix * (p.mode === 'bandpass' ? 1.5 : 1), t, tc)
    },
  }
}

function reverb(ctx: AudioContext, env: FxEnv): Built<'reverb'> {
  const input = ctx.createGain()
  const out = ctx.createGain()
  const level = ctx.createGain()
  const gate = ctx.createGain()
  input.connect(out)
  input.connect(level).connect(gate)
  let space: ReverbSpace | null = null
  return {
    in: input,
    out,
    nodes: [input, out, level, gate],
    apply: (p, t, tc) => {
      if (p.space !== space) {
        if (space) gate.disconnect()
        space = p.space
        gate.connect(env.space(space))
      }
      setParam(level.gain, p.level * 0.7, t, tc)
    },
    gate: (gain, t, tc) => setParam(gate.gain, gain, t, tc),
  }
}

function build(ctx: AudioContext, type: FxType, env: FxEnv): Built<FxType> {
  switch (type) {
    case 'compressor':
      return compressor(ctx) as Built<FxType>
    case 'drive':
      return drive(ctx) as Built<FxType>
    case 'chorus':
      return chorus(ctx) as Built<FxType>
    case 'delay':
      return delay(ctx, env) as Built<FxType>
    case 'filter':
      return filter(ctx) as Built<FxType>
    case 'tremolo':
      return tremolo(ctx) as Built<FxType>
    case 'eq':
      return eq(ctx) as Built<FxType>
    case 'autopan':
      return autopan(ctx) as Built<FxType>
    case 'phaser':
      return phaser(ctx) as Built<FxType>
    case 'flanger':
      return flanger(ctx) as Built<FxType>
    case 'pingpong':
      return pingpong(ctx, env) as Built<FxType>
    case 'lofi':
      return lofi(ctx) as Built<FxType>
    case 'wah':
      return wah(ctx) as Built<FxType>
    case 'envelope':
      return envelope(ctx) as Built<FxType>
    case 'reverb':
      return reverb(ctx, env) as Built<FxType>
  }
}

// The node is built with the params of the slot already in place. A reverb slot is a passthrough with a tap into
// the shared space, the engine owns the spaces.
export function createFx(ctx: AudioContext, slot: FxSlot, env: FxEnv): FxNode {
  const built = build(ctx, slot.type, env)
  const apply = built.apply as (p: FxSlot['params'], t: number, tc: number) => void
  apply(slot.params, ctx.currentTime, 0)
  return {
    in: built.in,
    out: built.out,
    set: (params, t) => apply(params, t, SMOOTH),
    gate: built.gate,
    dispose: () => {
      for (const osc of built.lfos ?? []) {
        try {
          osc.stop()
        } catch {
          // already stopped
        }
        osc.disconnect()
      }
      built.nodes.forEach((n) => n.disconnect())
    },
  }
}
