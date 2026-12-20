import { LATENCY, playBass, playChord, playDrum, playMelody, sendDrone, setMix, setTempo, trackBus } from '../audio'
import { loadDrone } from '../audio/drone/load'
import { context } from '../audio/graph'
import { createTransport, type AudioSink, type Segment, type Timers } from '../audio/transport'
import { DEMOS } from '../demos'
import { createSongCompiler } from '../song/compile'
import { timelineOf } from '../theory/timeline'
import { kWeighted, measure, RATE, STEREO } from './loudness'

// Offline loudness of the parts of a demo, for the browser: the real audio graph, instruments, effects and drone worklet
// render into an OfflineAudioContext, driven by the real transport on a virtual clock. Used by e2e/demo-levels.spec.ts.

const TAIL = 3
// The render pauses every STEP seconds of audio to let the scheduler run AHEAD seconds in front of it.
const STEP = 0.5
const AHEAD = 1

export interface PartLevel {
  name: string
  seconds: number
  // Integrated loudness of the part in LUFS (BS.1770, see ./loudness.ts).
  lufs: number
  // The loudest 400 ms block of the part, in LUFS.
  momentary: number
  peak: number
}

export interface Levels {
  parts: PartLevel[]
  // Where the time went, in milliseconds.
  ms: { schedule: number; render: number; measure: number }
}

// The reverb impulses and the drum noise draw from Math.random: a fixed seed makes two runs read the same.
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The first `maxSeconds` of every part, once each, played one after the other.
export async function renderLevels(id: string, maxSeconds: number): Promise<Levels> {
  const t0 = performance.now()
  Math.random = seeded(1)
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
    // The graph asks a suspended context to resume every time it is used, which would let the render run on while
    // the scheduler is still working. Only the loop below resumes it.
    override resume() {
      return Promise.resolve()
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
  // The audio functions take a delay from the current time of the context, which here is the render position.
  const at = (delay: number) => delay + clock - (ctx as unknown as OfflineAudioContext).currentTime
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

  const offline = ctx as unknown as OfflineAudioContext
  const droneNode = worklets.at(-1)
  if (hasDrone && !droneNode) throw new Error('The drone worklet was never created')
  const delivered = () =>
    new Promise((done) => {
      if (!droneNode) return done(null)
      droneNode.port.onmessage = done
      droneNode.port.postMessage({ type: 'ping' })
    })
  // The virtual clock stays AHEAD seconds in front of the render, so the nodes of a note exist only around the moment
  // it sounds, as in playback. Scheduling the whole song before the first render quantum made Canon render about ten
  // times slower.
  let scheduling = 0
  const runTo = (limit: number) => {
    const began = performance.now()
    while (queue.length > 0) {
      queue.sort((a, b) => a.due - b.due || a.id - b.id)
      const next = queue[0]
      if (next.due > limit) break
      clock = next.due
      if (next.every === null) queue.shift()
      else next.due += next.every
      next.action()
    }
    scheduling += performance.now() - began
  }
  runTo(AHEAD)
  await delivered()
  let reached = offline.suspend(STEP)
  const rendering = offline.startRendering()
  for (let position = STEP; position < seconds; position += STEP) {
    await reached
    runTo(position + AHEAD)
    await delivered()
    if (position + STEP < seconds) reached = offline.suspend(position + STEP)
    await OfflineAudioContext.prototype.resume.call(offline)
  }
  const buffer = await rendering
  const t2 = performance.now()
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const filtered = channels.map(kWeighted)
  const parts = segments.map((_, i) => {
    const from = Math.round((starts[i] + LATENCY) * RATE)
    const to = Math.min(Math.round((starts[i] + lengths[i] + LATENCY) * RATE), buffer.length)
    let peak = 0
    for (const ch of channels) for (let k = from; k < to; k++) peak = Math.max(peak, Math.abs(ch[k]))
    return {
      name: song.parts[i].name,
      seconds: lengths[i],
      ...measure(filtered, STEREO, from, to),
      peak: 20 * Math.log10(peak),
    }
  })
  return { parts, ms: { schedule: scheduling, render: t2 - t0 - scheduling, measure: performance.now() - t2 } }
}
