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
