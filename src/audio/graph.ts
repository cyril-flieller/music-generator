import { isTrackBus, type Bus, type FixedBus, type FxSlot, type FxType, type ReverbSpace, type TrackBus } from './fx'
import { loadDrone } from './drone/load'
import {
  MEASURED_SPACES,
  SMOOTH,
  createFx,
  createSpace,
  setParam,
  type FxNode,
  type Measured,
  type SpaceNode,
} from './fxNodes'
import { bufferFor, loadBanks } from './samples'
import { channelOf, getMix, isAudible, subscribeMix, subscribeSolo } from './mixStore'

const TRIM: Record<FixedBus, number> = { chords: 0.75, bass: 1.15, drums: 0.9, melody: 0.9, drone: 0.8 }

// A gentle low-pass at the head of each track. The bass one takes the edge off the upper
// harmonics, which is what sounds harsh on headphones. The drone one stays high so it keeps its air and grain.
const TONE: Record<FixedBus, number> = { chords: 12000, bass: 1600, drums: 16000, melody: 14000, drone: 16000 }

const trimOf = (bus: Bus) => (isTrackBus(bus) ? 0.9 : TRIM[bus])
const toneOf = (bus: Bus) => (isTrackBus(bus) ? 14000 : TONE[bus])

// Time constants: a mute ramps in about 10 ms, the duck around a rewire as well.
const MUTE_TC = 0.003
const DUCK_TC = 0.003
const DUCK_MS = 10

interface SlotNode {
  type: FxType
  node: FxNode
}

interface Tap {
  analyser: AnalyserNode
  from: AudioNode
  data: Float32Array<ArrayBuffer>
  count: number
  dead: boolean
}

interface Strip {
  bus: Bus
  input: GainNode
  tone: BiquadFilterNode
  fader: GainNode
  mute: GainNode
  panner: StereoPannerNode
  output: GainNode
  slots: Map<number, SlotNode>
  wired: string
  pending: ReturnType<typeof setTimeout> | null
  audible: boolean | null
  fresh: boolean
  dispose: () => void
}

interface Graph {
  ctx: AudioContext
  strips: Partial<Record<Bus, Strip>>
  strip: (bus: Bus) => Strip
  out: GainNode
  space: (space: ReverbSpace) => AudioNode
  spaces: Partial<Record<ReverbSpace, SpaceNode>>
  arriving: Promise<void>[]
  taps: Map<string, Tap>
  fresh: boolean
}

// The measured impulse of a bank when it is decoded and already at the rate of the context, which a convolver needs.
function measuredOf(ctx: AudioContext, bank: string): Measured | null {
  const hit = bufferFor(bank, 0, 1)
  return hit && hit.buffer.sampleRate === ctx.sampleRate ? { buffer: hit.buffer, trim: hit.gain } : null
}

// Loads the bank if nobody did, and brings it to the rate of the context. Null when it is not there.
async function measuredLater(ctx: AudioContext, bank: string): Promise<Measured | null> {
  await loadBanks([bank])
  const hit = bufferFor(bank, 0, 1)
  if (!hit) return null
  const { buffer } = hit
  if (buffer.sampleRate === ctx.sampleRate) return { buffer, trim: hit.gain }
  const offline = new OfflineAudioContext(
    buffer.numberOfChannels,
    Math.ceil(buffer.duration * ctx.sampleRate),
    ctx.sampleRate,
  )
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start()
  return { buffer: await offline.startRendering(), trim: hit.gain }
}

let graph: Graph | null = null
let tempo = 90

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

  // One convolver per space, created the first time a reverb slot asks for it and shared by every channel.
  // The return goes straight to the master, so a muted channel still lets its tail ring out.
  const spaces: Partial<Record<ReverbSpace, SpaceNode>> = {}
  const arriving: Promise<void>[] = []
  const space = (name: ReverbSpace): AudioNode => {
    let node = spaces[name]
    if (!node) {
      const bank = MEASURED_SPACES[name]
      const there = bank ? measuredOf(ctx, bank) : null
      node = createSpace(ctx, name, out, there)
      spaces[name] = node
      if (bank && !there) {
        const made = node
        arriving.push(
          measuredLater(ctx, bank).then((measured) => {
            if (measured) made.use(measured)
          }),
        )
      }
    }
    return node.input
  }

  const strip = (bus: Bus): Strip => {
    const input = ctx.createGain()
    input.gain.value = trimOf(bus)
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = toneOf(bus)
    tone.Q.value = 0.5
    const fader = ctx.createGain()
    const mute = ctx.createGain()
    const panner = ctx.createStereoPanner()
    const output = ctx.createGain()
    input.connect(tone).connect(fader).connect(mute).connect(panner).connect(output).connect(out)
    const slots = new Map<number, SlotNode>()
    const self: Strip = {
      bus,
      input,
      tone,
      fader,
      mute,
      panner,
      output,
      slots,
      wired: '',
      pending: null,
      audible: null,
      fresh: true,
      dispose: () => {
        if (self.pending !== null) clearTimeout(self.pending)
        self.pending = null
        for (const { node } of slots.values()) node.dispose()
        slots.clear()
        const tap = g.taps.get(bus)
        if (tap) {
          tap.dead = true
          tap.analyser.disconnect()
          g.taps.delete(bus)
        }
        ;[input, tone, fader, mute, panner, output].forEach((n) => n.disconnect())
      },
    }
    return self
  }
  const g: Graph = { ctx, strips: {}, strip, out, space, spaces, arriving, taps: new Map(), fresh: true }
  return g
}

const slotEnv = (g: Graph) => ({ bpm: () => tempo, space: g.space })

const chainKey = (fx: readonly FxSlot[]) =>
  fx
    .filter((s) => s.on)
    .map((s) => `${s.id}:${s.type}`)
    .join('|')

// Brings the nodes of a strip in line with the effect list of its channel: nodes of slots that keep their id and
// type are reused, the others are built or disposed, and the whole chain is wired again in order.
function rewire(g: Graph, s: Strip) {
  const channel = channelOf(s.bus)
  const live = channel.fx.filter((slot) => slot.on)
  const t = g.ctx.currentTime
  s.tone.disconnect()
  for (const { node } of s.slots.values()) node.out.disconnect()
  for (const [id, entry] of s.slots) {
    if (!live.some((slot) => slot.id === id && slot.type === entry.type)) {
      entry.node.dispose()
      s.slots.delete(id)
    }
  }
  const level = isAudible(s.bus, channel) ? channel.volume : 0
  for (const slot of live) {
    if (s.slots.has(slot.id)) continue
    const node = createFx(g.ctx, slot, slotEnv(g))
    node.gate?.(level, t, 0)
    s.slots.set(slot.id, { type: slot.type, node })
  }
  let prev: AudioNode = s.tone
  for (const slot of live) {
    const entry = s.slots.get(slot.id)
    if (!entry) continue
    prev.connect(entry.node.in)
    prev = entry.node.out
  }
  prev.connect(s.fader)
  s.wired = chainKey(channel.fx)
}

// A change of structure (add, remove, reorder, bypass, type) is rewired behind a short duck of the strip output.
function reconcile(g: Graph, s: Strip) {
  const channel = channelOf(s.bus)
  const t = g.ctx.currentTime
  for (const slot of channel.fx) {
    const entry = s.slots.get(slot.id)
    if (slot.on && entry?.type === slot.type) entry.node.set(slot.params, t)
  }
  if (s.pending !== null || chainKey(channel.fx) === s.wired) return
  if (s.fresh) {
    rewire(g, s)
    return
  }
  s.output.gain.setTargetAtTime(0, t, DUCK_TC)
  s.pending = setTimeout(() => {
    s.pending = null
    rewire(g, s)
    s.output.gain.setTargetAtTime(1, g.ctx.currentTime, DUCK_TC)
  }, DUCK_MS)
}

function applyStrip(g: Graph, s: Strip) {
  const channel = channelOf(s.bus)
  const t = g.ctx.currentTime
  const tc = s.fresh ? 0 : SMOOTH
  const audible = isAudible(s.bus, channel)
  setParam(s.fader.gain, channel.volume, t, tc)
  setParam(s.mute.gain, audible ? 1 : 0, t, s.fresh ? 0 : MUTE_TC)
  setParam(s.panner.pan, channel.pan, t, tc)
  reconcile(g, s)
  const gateTc = s.fresh ? 0 : s.audible === audible ? SMOOTH : MUTE_TC
  for (const { node } of s.slots.values()) node.gate?.(audible ? channel.volume : 0, t, gateTc)
  s.audible = audible
  s.fresh = false
}

function applyMix(g: Graph) {
  const t = g.ctx.currentTime
  for (const s of Object.values(g.strips)) if (s) applyStrip(g, s)
  const { master, masterMuted } = getMix()
  setParam(g.out.gain, masterMuted ? 0 : master * 0.22, t, g.fresh ? 0 : SMOOTH)
  g.fresh = false
}

function stripOf(g: Graph, bus: Bus): Strip {
  let s = g.strips[bus]
  if (!s) {
    s = g.strip(bus)
    g.strips[bus] = s
    applyStrip(g, s)
  }
  return s
}

const refresh = () => {
  if (graph) applyMix(graph)
}

subscribeMix(refresh)
subscribeSolo(refresh)

// The delay repeats on a division of the current tempo.
export function setTempo(bpm: number) {
  tempo = bpm
  refresh()
}

// The signal of a channel before its tone, effects, fader and mute, for the drone grain to record. Taken at the strip
// input, which effect rewiring never disconnects. Builds the strip if needed; a dropped track strip gives a new one.
export function channelInput(bus: Bus): AudioNode {
  return stripOf(ensureGraph(), bus).input
}

export const stripBuses = (): string[] => Object.keys(graph?.strips ?? {})

// Which impulse a space runs on, null while no channel has built it.
export const reverbSource = (space: ReverbSpace) => graph?.spaces[space]?.source() ?? null

// Resolves when the measured impulses that were on their way have come in, or have failed.
export const reverbsReady = () => Promise.all(graph?.arriving ?? []).then(() => {})

export function dropStrip(bus: TrackBus) {
  graph?.strips[bus]?.dispose()
  if (graph) delete graph.strips[bus]
}

export interface Meter {
  read: () => { peak: number; rms: number }
  dispose: () => void
}

const SILENCE = { peak: 0, rms: 0 }

// A level reader on a channel output, or on the master before the limiter. It never creates the audio context:
// it returns null until the first sound or resume built it. The analyser is attached on the first meter of a
// target and detached when the last one is disposed.
export function createMeter(target: Bus | 'master'): Meter | null {
  const g = graph
  if (!g) return null
  const key = target
  let tap = g.taps.get(key)
  if (!tap) {
    const from = target === 'master' ? g.out : stripOf(g, target).output
    const analyser = g.ctx.createAnalyser()
    analyser.fftSize = 256
    from.connect(analyser)
    tap = { analyser, from, data: new Float32Array(analyser.fftSize), count: 0, dead: false }
    g.taps.set(key, tap)
  }
  const mine = tap
  mine.count++
  let disposed = false
  return {
    read: () => {
      if (disposed || mine.dead) return SILENCE
      mine.analyser.getFloatTimeDomainData(mine.data)
      let peak = 0
      let sum = 0
      for (const v of mine.data) {
        peak = Math.max(peak, Math.abs(v))
        sum += v * v
      }
      return { peak, rms: Math.sqrt(sum / mine.data.length) }
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      if (--mine.count > 0 || mine.dead) return
      mine.dead = true
      mine.from.disconnect(mine.analyser)
      if (g.taps.get(key) === mine) g.taps.delete(key)
    },
  }
}

function ensureGraph(): Graph {
  if (!graph) {
    graph = build()
    applyMix(graph)
  }
  return graph
}

// Browsers keep the context suspended until a user gesture. Call this from the click handler and wait for
// it before scheduling, otherwise the first notes are queued on a clock that does not advance.
export async function resumeAudio(): Promise<boolean> {
  const { ctx } = ensureGraph()
  const running = () => ctx.state === 'running'
  if (!running()) {
    try {
      await ctx.resume()
    } catch {
      return false
    }
  }
  if (running()) void loadDrone(ctx)
  return running()
}

export function context(bus: Bus = 'chords'): { ctx: AudioContext; master: AudioNode } {
  const g = ensureGraph()
  if (g.ctx.state === 'suspended') Promise.resolve(g.ctx.resume()).catch(() => {})
  return { ctx: g.ctx, master: stripOf(g, bus).input }
}

export const LATENCY = 0.02

export const audioTime = () => context().ctx.currentTime

export const startTime = (delay = 0) => audioTime() + LATENCY + delay
