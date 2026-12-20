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

const SPACES: Record<ReverbSpace, { seconds: number; decay: number }> = {
  room: { seconds: 0.7, decay: 2.5 },
  hall: { seconds: 2.4, decay: 3 },
  plate: { seconds: 1.6, decay: 2 },
}

export function impulse(ctx: AudioContext, space: ReverbSpace) {
  const { seconds, decay } = SPACES[space]
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay
  }
  return buffer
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
