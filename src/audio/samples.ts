// Sampled instruments. A bank is a folder under public/samples/<id> with a manifest.json and one audio file per root
// note and velocity layer. Nothing here waits: bufferFor answers from what is decoded, and a voice falls back to its
// oscillator recipe while the bank is not there.

export interface BankManifest {
  // A trim on the level of every note of the bank, to sit where the oscillator recipe it stands for sits.
  gain: number
  layers: {
    // The velocities (0 to 1) the layer answers: from included, to excluded, except for the last layer which takes 1.
    from: number
    to: number
    // loopStart and loopEnd, in seconds of the file, make a sustained recording hold for as long as the note does.
    samples: { root: number; file: string; loopStart?: number; loopEnd?: number }[]
  }[]
}

export interface SampleLoader {
  manifest: (bank: string) => Promise<BankManifest>
  decode: (bank: string, file: string) => Promise<AudioBuffer>
}

export interface SampleHit {
  buffer: AudioBuffer
  rate: number
  gain: number
  loop?: { start: number; end: number }
}

type Status = 'loading' | 'ready' | 'failed'

interface Layer {
  from: number
  to: number
  roots: { root: number; buffer: AudioBuffer; loop?: { start: number; end: number } }[]
}

interface Bank {
  status: Status
  load: Promise<void> | null
  layers: Layer[]
  gain: number
  bytes: number
  used: number
}

// About twice the piano once decoded. The banks of the current song are never evicted, whatever they weigh.
const DEFAULT_MAX_BYTES = 256 * 1024 * 1024
// How long a play press waits for the banks of the song before it starts on the oscillator recipes.
export const READY_WAIT_MS = 1500

const banks = new Map<string, Bank>()
let wanted = new Set<string>()
let clock = 0
let maxBytes = DEFAULT_MAX_BYTES
let loader: SampleLoader | null = null

const bytesOf = (b: AudioBuffer) => b.length * b.numberOfChannels * 4

export function pickFormat(
  canPlay: (type: string) => string = (type) => (typeof Audio === 'undefined' ? '' : new Audio().canPlayType(type)),
): 'ogg' | 'm4a' {
  return canPlay('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a'
}

let decoder: OfflineAudioContext | null = null

// Decoding does not need the audio graph, which stays unbuilt until the first sound.
export function fetchLoader(): SampleLoader {
  const base = (bank: string) => `${import.meta.env.BASE_URL}samples/${bank}/`
  const format = pickFormat()
  return {
    manifest: async (bank) => {
      const res = await fetch(`${base(bank)}manifest.json`)
      if (!res.ok) throw new Error(`${bank}: manifest ${res.status}`)
      return res.json()
    },
    decode: async (bank, file) => {
      const res = await fetch(`${base(bank)}${file}.${format}`)
      if (!res.ok) throw new Error(`${bank}/${file}: ${res.status}`)
      decoder ??= new OfflineAudioContext(2, 1, 44100)
      return decoder.decodeAudioData(await res.arrayBuffer())
    },
  }
}

export function configureSamples(options: { loader?: SampleLoader | null; maxBytes?: number }) {
  if (options.loader !== undefined) loader = options.loader
  if (options.maxBytes !== undefined) maxBytes = options.maxBytes
}

export function resetSamples() {
  banks.clear()
  wanted = new Set()
  clock = 0
  maxBytes = DEFAULT_MAX_BYTES
  loader = null
}

const total = () => [...banks.values()].reduce((s, b) => s + b.bytes, 0)

// Drops the banks that were used the longest ago, among the ones the current song does not use, until the cache fits.
function evict() {
  const idle = [...banks.entries()]
    .filter(([id, b]) => b.status === 'ready' && !wanted.has(id))
    .sort((a, b) => a[1].used - b[1].used)
  for (const [id] of idle) {
    if (total() <= maxBytes) return
    banks.delete(id)
  }
}

async function fetchBank(id: string, bank: Bank) {
  const l = (loader ??= fetchLoader())
  const manifest = await l.manifest(id)
  const layers: Layer[] = await Promise.all(
    manifest.layers.map(async ({ from, to, samples }) => ({
      from,
      to,
      roots: (
        await Promise.all(
          samples.map(async (s) => ({
            root: s.root,
            buffer: await l.decode(id, s.file),
            loop:
              s.loopStart !== undefined && s.loopEnd !== undefined && s.loopEnd > s.loopStart
                ? { start: s.loopStart, end: s.loopEnd }
                : undefined,
          })),
        )
      ).sort((a, b) => a.root - b.root),
    })),
  )
  bank.layers = layers.sort((a, b) => a.from - b.from)
  bank.gain = manifest.gain
  bank.bytes = layers.reduce((s, layer) => s + layer.roots.reduce((n, r) => n + bytesOf(r.buffer), 0), 0)
}

function request(id: string): Promise<void> {
  const known = banks.get(id)
  if (known && known.status !== 'failed') return known.load ?? Promise.resolve()
  const bank: Bank = { status: 'loading', load: null, layers: [], gain: 1, bytes: 0, used: ++clock }
  banks.set(id, bank)
  bank.load = fetchBank(id, bank).then(
    () => {
      bank.status = 'ready'
      bank.load = null
      evict()
    },
    () => {
      bank.status = 'failed'
      bank.load = null
    },
  )
  return bank.load
}

// Starts what is not loaded and not loading yet, once per bank however many callers ask. A failure is not an error:
// the bank stays out and its instruments play their recipe. Asking again after a failure tries again.
export function loadBanks(ids: Iterable<string>): Promise<void> {
  return Promise.all([...ids].map(request)).then(() => {})
}

// The banks the current song plays. They are loaded, and they are the ones the cache never drops.
export function setSongBanks(ids: Iterable<string>): Promise<void> {
  wanted = new Set(ids)
  for (const id of wanted) {
    const bank = banks.get(id)
    if (bank) bank.used = ++clock
  }
  evict()
  return loadBanks(wanted)
}

// Resolves when the banks are loaded or failed, or after `ms`, whichever comes first.
export async function banksReady(ids: Iterable<string>, ms = READY_WAIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<void>((done) => {
    timer = setTimeout(done, ms)
  })
  try {
    await Promise.race([loadBanks(ids), late])
  } finally {
    clearTimeout(timer)
  }
}

export const bankStatus = (id: string): Status | 'idle' => banks.get(id)?.status ?? 'idle'

// The sample whose root is nearest to the note, in the layer that answers the velocity, with the rate that brings it to
// the pitch. Null when the bank is not decoded.
export function bufferFor(id: string, midi: number, velocity: number): SampleHit | null {
  const bank = banks.get(id)
  if (!bank || bank.status !== 'ready' || bank.layers.length === 0) return null
  bank.used = ++clock
  const layer = bank.layers.find((l) => velocity >= l.from && velocity < l.to) ?? bank.layers.at(velocity < 0 ? 0 : -1)
  if (!layer || layer.roots.length === 0) return null
  let best = layer.roots[0]
  for (const r of layer.roots) if (Math.abs(r.root - midi) < Math.abs(best.root - midi)) best = r
  return { buffer: best.buffer, rate: 2 ** ((midi - best.root) / 12), gain: bank.gain, loop: best.loop }
}

// Every recording of one root in the layer that answers the velocity, in manifest order: the round robins of a drum hit.
// Null when the bank is not decoded or has no recording of the root.
export function variantsFor(
  id: string,
  root: number,
  velocity: number,
): { buffers: AudioBuffer[]; gain: number } | null {
  const bank = banks.get(id)
  if (!bank || bank.status !== 'ready') return null
  bank.used = ++clock
  const layer = bank.layers.find((l) => velocity >= l.from && velocity < l.to) ?? bank.layers.at(velocity < 0 ? 0 : -1)
  const buffers = layer?.roots.filter((r) => r.root === root).map((r) => r.buffer) ?? []
  return buffers.length > 0 ? { buffers, gain: bank.gain } : null
}
