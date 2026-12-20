import { LATENCY, playBass, playChord, playDrum, playMelody, sendDrone, setMix, setTempo, trackBus } from '../audio'
import { loadDrone } from '../audio/drone/load'
import { context } from '../audio/graph'
import { createTransport, SCHEDULE_AHEAD, TICK_MS, type AudioSink, type Segment, type Timers } from '../audio/transport'
import { DEMOS } from '../demos'
import { createSongCompiler } from '../song/compile'
import { timelineOf } from '../theory/timeline'

// Offline loudness of the parts of a demo, for the browser: the real audio graph, instruments, effects and drone worklet
// render into an OfflineAudioContext, driven by the real transport on a virtual clock. Used by e2e/demo-levels.spec.ts.

const RATE = 48000
const TAIL = 3

export interface PartLevel {
  name: string
  seconds: number
  // Integrated loudness of the part in LUFS (BS.1770: K-weighted, 400 ms blocks, absolute and relative gates).
  lufs: number
  // The loudest 400 ms block of the part, in LUFS.
  momentary: number
  peak: number
}

// BS.1770 K-weighting at 48 kHz: a high shelf then a high-pass, as direct form I biquads.
const K_WEIGHTING = [
  { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
  { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] },
]

function weighted(samples: Float32Array): Float64Array {
  let x = Float64Array.from(samples)
  for (const { b, a } of K_WEIGHTING) {
    const y = new Float64Array(x.length)
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < x.length; i++) {
      const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2
      x2 = x1
      x1 = x[i]
      y2 = y1
      y1 = v
      y[i] = v
    }
    x = y
  }
  return x
}

const db = (power: number) => -0.691 + 10 * Math.log10(power)

function measure(channels: Float64Array[], from: number, to: number) {
  const block = Math.round(0.4 * RATE)
  const hop = Math.round(0.1 * RATE)
  const powers: number[] = []
  for (let start = from; start + block <= to; start += hop) {
    let power = 0
    for (const ch of channels) {
      let sum = 0
      for (let i = start; i < start + block; i++) sum += ch[i] * ch[i]
      power += sum / block
    }
    powers.push(power)
  }
  const audible = powers.filter((p) => db(p) > -70)
  if (audible.length === 0) return { lufs: -Infinity, momentary: -Infinity }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const gate = db(mean(audible)) - 10
  const gated = audible.filter((p) => db(p) > gate)
  return { lufs: db(mean(gated)), momentary: db(Math.max(...powers)) }
}

// The first `maxSeconds` of every part, once each, played one after the other.
export async function renderLevels(id: string, maxSeconds: number): Promise<PartLevel[]> {
  const demo = DEMOS.find((d) => d.id === id)
  if (!demo) throw new Error(`No demo ${id}`)
  const song = demo.build()
  const segments: Segment[] = createSongCompiler()(song).map((s) => {
    const { inputs } = s
    const fit = (n: number) => (timelineOf(n, inputs.changes, inputs.meter).total * 60) / inputs.bpm <= maxSeconds
    let count = inputs.chords.length
    while (count > 1 && !fit(count)) count--
    return { ...s, repeat: 1, inputs: { ...inputs, chords: inputs.chords.slice(0, count) } }
  })
  const lengths = segments.map(({ inputs }) => {
    const { total } = timelineOf(inputs.chords.length, inputs.changes, inputs.meter)
    return (total * 60) / inputs.bpm
  })
  const seconds = lengths.reduce((a, b) => a + b, 0) + TAIL

  const g = globalThis as unknown as { AudioContext: unknown; AudioWorkletNode: typeof AudioWorkletNode }
  g.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, Math.ceil(seconds * RATE), RATE)
    }
  }
  const worklets: AudioWorkletNode[] = []
  const NativeNode = g.AudioWorkletNode
  g.AudioWorkletNode = class extends NativeNode {
    constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
      super(...args)
      worklets.push(this)
    }
  }

  setMix(song.mix)
  setTempo(segments[0].inputs.bpm)
  const { ctx } = context()
  const hasDrone = segments.some((s) => s.inputs.drone)
  if (hasDrone) {
    await loadDrone(ctx)
    sendDrone({ type: 'clock', bars: 0, bpm: segments[0].inputs.bpm, beats: 4 }, 0)
    await new Promise((done) => setTimeout(done, 100))
  }

  let clock = 0
  let nextId = 1
  const queue: { id: number; due: number; every: number | null; action: () => void }[] = []
  const add = (action: () => void, ms: number, every: number | null) => {
    queue.push({ id: nextId, due: clock + ms / 1000, every, action })
    return nextId++
  }
  const clear = (timer: number) => void queue.splice(0, queue.length, ...queue.filter((t) => t.id !== timer))
  const timers: Timers = {
    setTimeout: (action, ms) => add(action, ms, null),
    setInterval: (action, ms) => add(action, ms, ms / 1000),
    clearTimeout: clear,
    clearInterval: clear,
  }
  const at = (delay: number) => delay + clock
  const sink: AudioSink = {
    latency: LATENCY,
    playChord: (m, d, delay, ...rest) => playChord(m, d, at(delay), ...rest),
    playBass: (m, d, delay, ...rest) => playBass(m, d, at(delay), ...rest),
    playMelody: (m, d, delay, ...rest) => playMelody(m, d, at(delay), ...rest),
    playDrum: (voice, kit, delay, level) => playDrum(voice, kit, at(delay), level),
    drone: (event, delay) => sendDrone(event, at(delay)),
    stopAll: () => {},
    trackBus,
  }

  const starts: number[] = []
  const transport = createTransport({
    live: { current: segments[0].inputs },
    now: () => clock,
    timers,
    sink,
    onPlaying: () => {},
    onBarStart: () => {},
    onSegment: (partId) => {
      if (partId !== null) starts.push(clock)
    },
  })
  transport.play({ segments: () => segments, loop: false })
  // A tick schedules SCHEDULE_AHEAD seconds ahead, so running one more of them past the last timer flushes the end.
  while (queue.length > 0 && clock < seconds + SCHEDULE_AHEAD + TICK_MS) {
    queue.sort((a, b) => a.due - b.due || a.id - b.id)
    const next = queue[0]
    clock = next.due
    if (next.every === null) queue.shift()
    else next.due += next.every
    next.action()
  }

  if (hasDrone) {
    const node = worklets.at(-1)
    if (!node) throw new Error('The drone worklet was never created')
    const delivered = new Promise((done) => (node.port.onmessage = done))
    node.port.postMessage({ type: 'ping' })
    await delivered
  }

  const buffer = await (ctx as unknown as OfflineAudioContext).startRendering()
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const filtered = channels.map(weighted)
  return segments.map((_, i) => {
    const from = Math.round((starts[i] + LATENCY) * RATE)
    const to = Math.min(Math.round((starts[i] + lengths[i] + LATENCY) * RATE), buffer.length)
    let peak = 0
    for (const ch of channels) for (let k = from; k < to; k++) peak = Math.max(peak, Math.abs(ch[k]))
    return {
      name: song.parts[i].name,
      seconds: lengths[i],
      ...measure(filtered, from, to),
      peak: 20 * Math.log10(peak),
    }
  })
}
