import {
  BASS_SOUNDS,
  CHORD_SOUNDS,
  DRUM_KITS,
  LATENCY,
  MELODY_SOUNDS,
  playBass,
  playChord,
  playDrum,
  playMelody,
  sendDrone,
  setMix,
  setTempo,
  trackBus,
} from '../audio'
import { loadDrone } from '../audio/drone/load'
import { resetDrums } from '../audio/drums'
import { DEFAULT_MIX, type FxSlot } from '../audio/fx'
import { context, reverbSource, reverbsReady } from '../audio/graph'
import { configureSamples, fetchLoader, pickFormat, setSongBanks } from '../audio/samples'
import { createTransport, type AudioSink, type Segment, type Timers } from '../audio/transport'
import { DEMOS } from '../demos'
import { banksOfSong } from '../song/banks'
import { createSongCompiler } from '../song/compile'
import type { DrumVoice } from '../theory/drums'
import { timelineOf } from '../theory/timeline'
import { kWeighted, loudness, measure, RATE, STEREO } from './loudness'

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
  // How many notes played from a recording and how many from an oscillator recipe, over the whole render, and how many
  // of the recordings were drum hits.
  voices: { sampled: number; oscillators: number; drums: number }
  // The file format the banks were read in.
  format: string
  // The impulse the hall ran on: the measured one, the procedural one the hall falls back to, or null when no channel has a hall.
  ir: 'measured' | 'procedural' | null
}

// The drum noise draws from Math.random: a fixed seed makes two runs read the same.
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The first `maxSeconds` of every part, once each, played one after the other. The banks the demo needs are decoded
// before the render, as a press on play waits for them. With `samples` false every bank fails to load, which renders
// the oscillator recipes the sounds fall back to. With `measuredIr` false only the measured impulse of the hall fails to
// load, which renders the procedural hall.
export async function renderLevels(id: string, maxSeconds: number, samples = true, measuredIr = true): Promise<Levels> {
  const t0 = performance.now()
  Math.random = seeded(1)
  resetDrums()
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

  const decoded = new Set<AudioBuffer>()
  const hits = new Set<AudioBuffer>()
  const voices = { sampled: 0, oscillators: 0, drums: 0 }
  const NativeSource = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args) {
    if (this.buffer && decoded.has(this.buffer)) voices.sampled++
    if (this.buffer && hits.has(this.buffer)) voices.drums++
    return NativeSource.apply(this, args)
  }
  const NativeOsc = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (this: OscillatorNode, ...args) {
    voices.oscillators++
    return NativeOsc.apply(this, args)
  }
  const inner = fetchLoader()
  configureSamples({
    loader: {
      manifest: (bank) =>
        samples && (measuredIr || !bank.startsWith('ir/'))
          ? inner.manifest(bank)
          : Promise.reject(new Error('samples are off')),
      decode: async (bank, file) => {
        const buffer = await inner.decode(bank, file)
        decoded.add(buffer)
        if (bank.startsWith('drums/')) hits.add(buffer)
        return buffer
      },
    },
  })
  await setSongBanks(banksOfSong(song))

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
  await reverbsReady()
  let reached = offline.suspend(STEP)
  const rendering = offline.startRendering()
  for (let position = STEP; position < seconds; position += STEP) {
    await reached
    runTo(position + AHEAD)
    await delivered()
    await reverbsReady()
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
  return {
    parts,
    ms: { schedule: scheduling, render: t2 - t0 - scheduling, measure: performance.now() - t2 },
    voices,
    format: pickFormat(),
    ir: reverbSource('hall'),
  }
}

export interface SoundLevel {
  // Integrated loudness of the phrase in LUFS.
  lufs: number
  // How many notes played from a recording and how many from an oscillator recipe.
  sampled: number
  oscillators: number
  // Loudness of the last note over the 2.5 s before it ends, for the notes that are long enough to have one.
  late: number
}

// A phrase of one sound through the real graph, rendered offline: every entry of `notes` is played together, one every
// `step` seconds, as a melody line, a bass line (its first note) or as chords. With `samples` false the bank fails to load and the recipe plays.
export async function renderSound(
  sound: string,
  kind: 'chord' | 'melody' | 'bass',
  notes: number[][],
  options: { step: number; length: number; velocity: number; samples: boolean },
): Promise<SoundLevel> {
  Math.random = seeded(1)
  const seconds = notes.length * options.step + TAIL
  const g = globalThis as unknown as { AudioContext: unknown }
  g.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, Math.ceil(seconds * RATE), RATE)
    }
    override resume() {
      return Promise.resolve()
    }
  }
  const decoded = new Set<AudioBuffer>()
  const voices = { sampled: 0, oscillators: 0 }
  const nativeSource = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args) {
    if (this.buffer && decoded.has(this.buffer)) voices.sampled++
    return nativeSource.apply(this, args)
  }
  const nativeOsc = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (this: OscillatorNode, ...args) {
    voices.oscillators++
    return nativeOsc.apply(this, args)
  }
  const inner = fetchLoader()
  configureSamples({
    loader: {
      manifest: (bank) =>
        options.samples && !bank.startsWith('ir/')
          ? inner.manifest(bank)
          : Promise.reject(new Error('samples are off')),
      decode: async (bank, file) => {
        const buffer = await inner.decode(bank, file)
        decoded.add(buffer)
        return buffer
      },
    },
  })
  const bank = (kind === 'chord' ? CHORD_SOUNDS : kind === 'bass' ? BASS_SOUNDS : MELODY_SOUNDS)[sound]?.sample
  if (!bank) throw new Error(`${sound} has no sample bank`)
  await setSongBanks([bank])

  const { ctx } = context()
  notes.forEach((midis, i) => {
    if (kind === 'chord') playChord(midis, options.length, i * options.step, sound, options.velocity)
    else if (kind === 'bass') playBass(midis[0], options.length, i * options.step, sound, options.velocity)
    else for (const m of midis) playMelody(m, options.length, i * options.step, sound, options.velocity)
  })
  const buffer = await (ctx as unknown as OfflineAudioContext).startRendering()
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const { lufs } = loudness(channels, STEREO)
  const lastEnd = ((notes.length - 1) * options.step + options.length - 0.4) * RATE
  const tail = channels.map((c) => c.subarray(Math.max(0, Math.round(lastEnd - 2.5 * RATE)), Math.round(lastEnd)))
  return { lufs, ...voices, late: options.length > 4 ? loudness(tail, STEREO).lufs : NaN }
}

export interface SynthLevel {
  lufs: number
  oscillators: number
}

// A phrase of a synthesized sound, rendered like renderSound with no recordings. With `recipe` true the engine of the
// sound is taken off, so the oscillators it replaces play: the level it has to keep.
export async function renderSynth(
  sound: string,
  kind: 'chord' | 'melody' | 'bass',
  notes: number[][],
  options: { step: number; length: number; velocity: number; recipe: boolean },
): Promise<SynthLevel> {
  Math.random = seeded(1)
  const seconds = notes.length * options.step + TAIL
  const g = globalThis as unknown as { AudioContext: unknown }
  g.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, Math.ceil(seconds * RATE), RATE)
    }
    override resume() {
      return Promise.resolve()
    }
  }
  let oscillators = 0
  const nativeOsc = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (this: OscillatorNode, ...args) {
    oscillators++
    return nativeOsc.apply(this, args)
  }
  configureSamples({
    loader: {
      manifest: () => Promise.reject(new Error('samples are off')),
      decode: () => Promise.reject(new Error('off')),
    },
  })
  const catalog = kind === 'chord' ? CHORD_SOUNDS : kind === 'bass' ? BASS_SOUNDS : MELODY_SOUNDS
  const original = catalog[sound]
  if (!original) throw new Error(`No sound ${sound}`)
  if (options.recipe) catalog[sound] = { ...original, engine: undefined }
  try {
    const { ctx } = context()
    notes.forEach((midis, i) => {
      if (kind === 'chord') playChord(midis, options.length, i * options.step, sound, options.velocity)
      else if (kind === 'bass') playBass(midis[0], options.length, i * options.step, sound, options.velocity)
      else for (const m of midis) playMelody(m, options.length, i * options.step, sound, options.velocity)
    })
    const buffer = await (ctx as unknown as OfflineAudioContext).startRendering()
    const { lufs } = loudness([buffer.getChannelData(0), buffer.getChannelData(1)], STEREO)
    return { lufs, oscillators }
  } finally {
    catalog[sound] = original
  }
}

export interface DrumLevel {
  lufs: number
  // How many hits played from a recording.
  recorded: number
  // For a single hit: the mean power from 150 to 600 ms after its onset against the first 50 ms, in dB. How much of the
  // hit is left once the attack is over: a long decay, a room or a reverb raise it.
  tail: number
}

// One voice of a kit, hit `count` times, every `step` seconds at one velocity, through the real graph rendered offline.
// With `samples` false the bank fails to load and the synthesized voice plays, as the recipe sounds before the tone
// filter of the kit (a lowpass that leaves a hat nothing to play).
export async function renderDrumVoice(
  voice: DrumVoice,
  kit: string,
  options: { velocity: number; count: number; step: number; samples: boolean },
): Promise<DrumLevel> {
  Math.random = seeded(1)
  resetDrums()
  const seconds = options.count * options.step + TAIL
  const g = globalThis as unknown as { AudioContext: unknown }
  g.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, Math.ceil(seconds * RATE), RATE)
    }
    override resume() {
      return Promise.resolve()
    }
  }
  const decoded = new Set<AudioBuffer>()
  let recorded = 0
  const nativeSource = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args) {
    if (this.buffer && decoded.has(this.buffer)) recorded++
    return nativeSource.apply(this, args)
  }
  const inner = fetchLoader()
  configureSamples({
    loader: {
      manifest: (bank) => (options.samples ? inner.manifest(bank) : Promise.reject(new Error('samples are off'))),
      decode: async (bank, file) => {
        const buffer = await inner.decode(bank, file)
        decoded.add(buffer)
        return buffer
      },
    },
  })
  const bank = DRUM_KITS[kit]?.sample?.bank
  if (!bank) throw new Error(`${kit} has no sample bank`)
  if (!options.samples) DRUM_KITS[kit] = { ...DRUM_KITS[kit], lowpass: undefined }
  await setSongBanks([bank])

  const { ctx } = context()
  for (let i = 0; i < options.count; i++) playDrum(voice, kit, i * options.step, options.velocity)
  const buffer = await (ctx as unknown as OfflineAudioContext).startRendering()
  const { lufs } = loudness([buffer.getChannelData(0), buffer.getChannelData(1)], STEREO)
  return { lufs, recorded, tail: tailOf(buffer) }
}

function tailOf(buffer: AudioBuffer) {
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const mono = left.map((v, i) => (v + right[i]) / 2)
  const peak = mono.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const onset = mono.findIndex((v) => Math.abs(v) > 0.05 * peak)
  const power = (from: number, to: number) => {
    let sum = 0
    for (let i = onset + Math.round(from * RATE); i < onset + Math.round(to * RATE); i++) sum += mono[i] ** 2
    return sum / ((to - from) * RATE) + 1e-20
  }
  return 10 * Math.log10(power(0.15, 0.6) / power(0, 0.05))
}

export interface HallLevel {
  // Integrated loudness of the phrase and of the 3 s after its last chord, which is the tail of the hall alone, in LUFS.
  lufs: number
  tail: number
  ir: 'measured' | 'procedural' | null
}

// A phrase of an oscillator organ through a hall that takes `level` of the signal, rendered offline: the dry chords and
// the hall around them. With `measuredIr` false the measured impulse fails to load and the procedural hall runs.
export async function renderHall(measuredIr: boolean, level: number): Promise<HallLevel> {
  Math.random = seeded(1)
  const chords = [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
    [48, 55, 60, 64],
    [41, 48, 53, 57],
  ]
  const step = 2
  const seconds = chords.length * step + 5
  const g = globalThis as unknown as { AudioContext: unknown }
  g.AudioContext = class extends OfflineAudioContext {
    constructor() {
      super(2, Math.ceil(seconds * RATE), RATE)
    }
    override resume() {
      return Promise.resolve()
    }
  }
  const inner = fetchLoader()
  configureSamples({
    loader: {
      manifest: (bank) =>
        measuredIr ? inner.manifest(bank) : Promise.reject(new Error('the measured impulse is off')),
      decode: (bank, file) => inner.decode(bank, file),
    },
  })
  await setSongBanks(['ir/hall'])
  const mix = structuredClone(DEFAULT_MIX)
  const hall: FxSlot = { id: 1, on: true, type: 'reverb', params: { space: 'hall', level } }
  mix.channels.chords.fx = [hall]
  setMix(mix)
  const { ctx } = context()
  chords.forEach((midis, i) => playChord(midis, 1.6, i * step, 'organ', 0.7))
  await reverbsReady()
  const buffer = await (ctx as unknown as OfflineAudioContext).startRendering()
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const from = Math.round((chords.length * step - step + 1.6 + 0.2) * RATE)
  const tail = channels.map((c) => c.subarray(from, from + 3 * RATE))
  return { lufs: loudness(channels, STEREO).lufs, tail: loudness(tail, STEREO).lufs, ir: reverbSource('hall') }
}
