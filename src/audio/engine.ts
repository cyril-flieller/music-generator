import type { Instrument } from './instruments'

export type FixedBus = 'chords' | 'bass' | 'drums' | 'melody'
export type TrackBus = `track-${number}`
export type Bus = FixedBus | TrackBus

export const BUSES: FixedBus[] = ['chords', 'bass', 'drums', 'melody']

export const trackBus = (id: number): TrackBus => `track-${id}`
const isTrack = (bus: Bus): bus is TrackBus => bus.startsWith('track-')

export interface Channel {
  volume: number
  muted: boolean
  compression: number
  drive: number
  chorus: number
  delay: number
  reverb: number
}

export interface Mix {
  master: number
  masterMuted: boolean
  channels: Record<FixedBus, Channel> & Partial<Record<TrackBus, Channel>>
}

export const DEFAULT_MIX: Mix = {
  master: 1,
  masterMuted: false,
  channels: {
    chords: { volume: 1, muted: false, compression: 0.2, drive: 0, chorus: 0, delay: 0, reverb: 0.2 },
    bass: { volume: 1, muted: false, compression: 0.15, drive: 0, chorus: 0, delay: 0, reverb: 0.03 },
    drums: { volume: 1, muted: false, compression: 0.3, drive: 0, chorus: 0, delay: 0, reverb: 0.12 },
    melody: { volume: 1, muted: false, compression: 0.2, drive: 0, chorus: 0, delay: 0.15, reverb: 0.3 },
  },
}

// Every piano roll track starts from these settings.
const TRACK_CHANNEL: Channel = {
  volume: 1,
  muted: false,
  compression: 0.2,
  drive: 0,
  chorus: 0.1,
  delay: 0.1,
  reverb: 0.25,
}

const TRIM: Record<FixedBus, number> = { chords: 0.75, bass: 1.15, drums: 0.9, melody: 0.9 }

// A gentle low-pass at the head of each track. The bass one takes the edge off the upper
// harmonics, which is what sounds harsh on headphones.
const TONE: Record<FixedBus, number> = { chords: 12000, bass: 1600, drums: 16000, melody: 14000 }

const trimOf = (bus: Bus) => (isTrack(bus) ? 0.9 : TRIM[bus])
const toneOf = (bus: Bus) => (isTrack(bus) ? 14000 : TONE[bus])

export const channelOf = (bus: Bus): Channel => mix.channels[bus] ?? TRACK_CHANNEL

interface Strip {
  input: GainNode
  compressor: DynamicsCompressorNode
  shaper: WaveShaperNode
  driveOut: GainNode
  chorusWet: GainNode
  delay: DelayNode
  delayWet: GainNode
  output: GainNode
  send: GainNode
}

interface Graph {
  ctx: AudioContext
  strips: Partial<Record<Bus, Strip>>
  strip: (bus: Bus) => Strip
  out: GainNode
}

let graph: Graph | null = null
let tempo = 90
let mix: Mix = structuredClone(DEFAULT_MIX)
let active: { bus: Bus; stop: () => void }[] = []

function impulse(ctx: AudioContext, seconds = 2.4) {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  return buffer
}

function build(): Graph {
  const ctx = new AudioContext()
  const out = ctx.createGain()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -2
  limiter.knee.value = 6
  limiter.ratio.value = 20
  limiter.attack.value = 0.003
  limiter.release.value = 0.1
  out.connect(limiter).connect(ctx.destination)
  const reverb = ctx.createConvolver()
  reverb.buffer = impulse(ctx)
  reverb.connect(out)
  // Pedalboard order: compressor, drive, chorus, delay, then a reverb send at the very end.
  const strip = (bus: Bus): Strip => {
    const input = ctx.createGain()
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = toneOf(bus)
    tone.Q.value = 0.5
    const compressor = ctx.createDynamicsCompressor()
    compressor.attack.value = 0.008
    compressor.release.value = 0.2
    compressor.knee.value = 12
    const shaper = ctx.createWaveShaper()
    shaper.oversample = '2x'
    const driveOut = ctx.createGain()
    input.connect(tone).connect(compressor).connect(shaper).connect(driveOut)

    const chorusOut = ctx.createGain()
    const chorusDelay = ctx.createDelay(0.05)
    chorusDelay.delayTime.value = 0.018
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.7
    const depth = ctx.createGain()
    depth.gain.value = 0.004
    lfo.connect(depth).connect(chorusDelay.delayTime)
    lfo.start()
    const chorusWet = ctx.createGain()
    driveOut.connect(chorusOut)
    driveOut.connect(chorusDelay).connect(chorusWet).connect(chorusOut)

    const output = ctx.createGain()
    const delay = ctx.createDelay(2)
    const feedback = ctx.createGain()
    feedback.gain.value = 0.35
    const darken = ctx.createBiquadFilter()
    darken.type = 'lowpass'
    darken.frequency.value = 3500
    const delayWet = ctx.createGain()
    chorusOut.connect(output)
    chorusOut.connect(delay).connect(darken).connect(feedback).connect(delay)
    darken.connect(delayWet).connect(output)

    const send = ctx.createGain()
    output.connect(out)
    output.connect(send).connect(reverb)
    return { input, compressor, shaper, driveOut, chorusWet, delay, delayWet, output, send }
  }
  const strips: Partial<Record<Bus, Strip>> = {}
  for (const bus of BUSES) strips[bus] = strip(bus)
  return { ctx, strips, strip, out }
}

function applyMix(g: Graph) {
  const t = g.ctx.currentTime
  const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, t, 0.02)
  for (const [bus, s] of Object.entries(g.strips) as [Bus, Strip][]) {
    const c = channelOf(bus)
    set(s.input.gain, c.muted ? 0 : c.volume * trimOf(bus))
    set(s.compressor.threshold, -c.compression * 36)
    set(s.compressor.ratio, 1 + c.compression * 7)
    s.shaper.curve = c.drive > 0 ? driveCurve(1 + Math.round(c.drive * 20) / 2) : null
    // Web Audio compressors already add their own make-up gain, so none is added here.
    set(s.driveOut.gain, 1 - c.drive * 0.35)
    set(s.chorusWet.gain, c.chorus * 0.8)
    set(s.delay.delayTime, (60 / tempo) * 0.75)
    set(s.delayWet.gain, c.delay * 0.6)
    set(s.output.gain, 1 / (1 + c.chorus * 0.5))
    set(s.send.gain, c.reverb * 0.7)
  }
  set(g.out.gain, mix.masterMuted ? 0 : mix.master * 0.22)
}

export const getMix = () => mix

// The delay repeats on a dotted eighth of the current tempo.
export function setTempo(bpm: number) {
  tempo = bpm
  if (graph) applyMix(graph)
}

export function setMaster(next: Partial<Pick<Mix, 'master' | 'masterMuted'>>) {
  mix = { ...mix, ...next }
  if (graph) applyMix(graph)
}

export function setChannel(bus: Bus, next: Partial<Channel>) {
  mix = { ...mix, channels: { ...mix.channels, [bus]: { ...channelOf(bus), ...next } } }
  if (graph) applyMix(graph)
}

export function resetMix() {
  mix = structuredClone(DEFAULT_MIX)
  if (graph) applyMix(graph)
}

export function context(bus: Bus = 'chords'): { ctx: AudioContext; master: AudioNode } {
  if (!graph) {
    graph = build()
    applyMix(graph)
  }
  if (graph.ctx.state === 'suspended') void graph.ctx.resume()
  let strip = graph.strips[bus]
  if (!strip) {
    strip = graph.strip(bus)
    graph.strips[bus] = strip
    applyMix(graph)
  }
  return { ctx: graph.ctx, master: strip.input }
}

export const LATENCY = 0.02

export const audioTime = () => context().ctx.currentTime

export const startTime = (delay = 0) => audioTime() + LATENCY + delay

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
  const attack = Math.min(Math.max(inst.attack, bus === 'bass' ? 0.012 : 0), duration * 0.3)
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
  stopping.forEach((a) => {
    try {
      a.stop()
    } catch {
      // already stopped
    }
  })
  active = active.filter((a) => !stopping.includes(a))
}

export function track(nodes: AudioScheduledSourceNode[], bus: Bus = 'chords') {
  const entry = { bus, stop: () => nodes.forEach((n) => n.stop()) }
  active.push(entry)
  nodes[0].onended = () => {
    active = active.filter((a) => a !== entry)
  }
}
