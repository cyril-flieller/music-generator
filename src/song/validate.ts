import { DRUM_KITS } from '../audio/drums'
import {
  BUSES,
  FX_TYPES,
  MAX_FX,
  defaultChannel,
  sanitizeParams,
  trackBus,
  type Channel,
  type FxSlot,
  type FxType,
  type Mix,
} from '../audio/fx'
import { BASS_SOUNDS, CHORD_SOUNDS, MELODY_SOUNDS } from '../audio/instruments'
import { COMPACT_VIEWS, DEFAULT_ROLL_GRID, ROLL_GRIDS, type MelodyTrack } from '../audio/transport'
import { ARP_PATTERNS } from '../theory/arpeggio'
import { BASS_STYLES, BASS_TUNINGS, RHYTHMS, STYLE_RHYTHMS, defaultStyleRhythm, type BassStyle } from '../theory/bass'
import { CHORD_TYPES, QUALITY_IDS, SEVENTH_IDS } from '../theory/chords'
import { CHANGE_PATTERNS, CHORD_RHYTHMS, RHYTHM_PHRASES } from '../theory/comping'
import { DRUM_PATTERNS, DRUM_VOICES, type DrumVoice, type Hit } from '../theory/drums'
import { STEPS_PER_BEAT } from '../theory/melody'
import {
  DRONE_DESTS,
  DRONE_FOLLOWS,
  DRONE_LAYERS,
  DRONE_LOCKS,
  DRONE_PARAMS,
  DRONE_PATHS,
  BAR_STEPS,
  FADE_STEPS,
  FILTER_TYPES,
  FOLLOW_SOURCES,
  GLIDE_STEPS,
  GRAIN_SOURCES,
  MAX_DRAW_POINTS,
  MAX_FALL_MS,
  MAX_OCTAVE,
  MAX_RISE_MS,
  MAX_SECONDS,
  MIN_FALL_MS,
  MIN_OCTAVE,
  MIN_RISE_MS,
  MIN_SECONDS,
  PARTIALS,
  WAVE_SHAPES,
  type Corners,
  type DroneCycle,
  type DroneRoutes,
  type DroneWave,
  type Point,
  type SceneDrone,
} from '../theory/droneTypes'
import { IMPROV_RHYTHMS } from '../theory/improvLine'
import { MIN_LEVEL } from '../theory/expression'
import { STRING_SETS } from '../theory/neck'
import { PRESETS, settled, type Slot } from '../theory/presets'
import { RANDOM } from '../theory/progression'
import { ALL_MODES } from '../theory/scales'
import { DEFAULT_METER, METER_IDS } from '../theory/time'
import { TUNINGS } from '../voicing/guitar'
import { defaultTrackName } from './names'
import { defaultBass, defaultDrone, defaultDrums, defaultMelody, defaultScene, maxTrackId } from './scene'
import { cleanName, clampBpm, clampRepeat } from './song'
import {
  GENERATOR_VERSION,
  MAX_NOTES,
  MAX_PARTS,
  MAX_SLOTS,
  MAX_TRACKS,
  SONG_FORMAT,
  SONG_VERSION,
  type Part,
  type Scene,
  type SceneBass,
  type SceneChords,
  type SceneDrums,
  type SceneMelody,
  type Song,
  type VoicingChoices,
} from './types'

export type ValidateResult = { ok: true; song: Song } | { ok: false; error: string }

class Invalid extends Error {}

const fail = (path: string, what: string): never => {
  throw new Invalid(`${path}: ${what}`)
}

type Obj = Record<string, unknown>

const MAX_ID = 1_000_000_000
const MAX_STEP = 131_070
const MAX_DRUM_STEPS = 64
const MAX_ID_CHARS = 100

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)

const obj = (x: unknown, path: string): Obj => (isObj(x) ? x : fail(path, 'expected an object'))

const list = (x: unknown, path: string, max: number): unknown[] => {
  if (!Array.isArray(x)) return fail(path, 'expected a list')
  return x.length <= max ? x : fail(path, `too many entries (max ${max})`)
}

const text = (x: unknown, path: string): string => (typeof x === 'string' ? x : fail(path, 'expected a string'))

const ident = (x: unknown, path: string): string => {
  const s = text(x, path)
  return s.length >= 1 && s.length <= MAX_ID_CHARS ? s : fail(path, `expected 1 to ${MAX_ID_CHARS} characters`)
}

const num = (x: unknown, path: string): number =>
  typeof x === 'number' && Number.isFinite(x) ? x : fail(path, 'expected a number')

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const real = (x: unknown, path: string, min: number, max: number) => clamp(num(x, path), min, max)

const whole = (x: unknown, path: string, min: number, max: number, fallback?: number): number => {
  if (x === undefined && fallback !== undefined) return fallback
  const n = num(x, path)
  return Number.isInteger(n) ? clamp(n, min, max) : fail(path, 'expected an integer')
}

const flag = (x: unknown, path: string, fallback: boolean): boolean =>
  x === undefined ? fallback : typeof x === 'boolean' ? x : fail(path, 'expected true or false')

const known = (x: unknown, table: object, fallback: string): string =>
  typeof x === 'string' && Object.hasOwn(table, x) ? x : fallback

const oneOf = <T extends string>(x: unknown, options: readonly T[], fallback: T): T =>
  options.find((o) => o === x) ?? fallback

const MODES = Object.fromEntries(ALL_MODES.map((m) => [m.id, m]))
const PRESET_NAMES = new Set(PRESETS.map((p) => p.name))

function choices(x: unknown, count: number): VoicingChoices {
  const out: VoicingChoices = {}
  if (!isObj(x)) return out
  for (const [k, v] of Object.entries(x)) {
    const i = Number(k)
    if (!Number.isInteger(i) || i < 0 || i >= count || !isObj(v)) continue
    if (typeof v.key !== 'string' || typeof v.index !== 'number') continue
    if (!Number.isInteger(v.index) || v.index < 0 || v.index > 999) continue
    out[i] = { key: v.key, index: v.index }
  }
  return out
}

function validateChords(raw: unknown, path: string): SceneChords {
  const c = obj(raw, path)
  const base = defaultScene(() => '').chords
  const slots = list(c.slots, `${path}.slots`, MAX_SLOTS).map((s, i): Slot => {
    const at = `${path}.slots[${i}]`
    const slot = obj(s, at)
    const quality = QUALITY_IDS.find((q) => q === slot.quality)
    const alter = slot.alter === -1 || slot.alter === 1 ? slot.alter : undefined
    const seventh = SEVENTH_IDS.find((x) => x === slot.seventh)
    const dynamic = loose(slot.dynamic, MIN_LEVEL, 1, 1)
    return settled({
      degree: whole(slot.degree, `${at}.degree`, 0, 6),
      type: CHORD_TYPES.find((t) => t === slot.type) ?? 'triad',
      locked: flag(slot.locked, `${at}.locked`, false),
      ...(dynamic < 1 ? { dynamic } : {}),
      ...(quality ? { quality } : {}),
      ...(alter ? { alter } : {}),
      ...(seventh ? { seventh } : {}),
    })
  })
  if (slots.length < 1) fail(`${path}.slots`, 'expected at least one chord')
  const source = typeof c.source === 'string' && (c.source === RANDOM || PRESET_NAMES.has(c.source)) ? c.source : RANDOM
  const overrides = c.rhythmOverrides === undefined ? [] : list(c.rhythmOverrides, `${path}.rhythmOverrides`, MAX_SLOTS)
  return {
    key: typeof c.key === 'string' && /^[A-G][#b]{0,2}$/.test(c.key) ? c.key : base.key,
    mode: known(c.mode, MODES, base.mode),
    source,
    modified: source === RANDOM ? false : flag(c.modified, `${path}.modified`, false),
    slots,
    rhythm: known(c.rhythm, CHORD_RHYTHMS, base.rhythm),
    rhythmOverrides: overrides
      .slice(0, slots.length)
      .map((o) => (typeof o === 'string' && Object.hasOwn(CHORD_RHYTHMS, o) ? o : null)),
    phrase: known(c.phrase, RHYTHM_PHRASES, base.phrase),
    changes: known(c.changes, CHANGE_PATTERNS, base.changes),
    sound: known(c.sound, CHORD_SOUNDS, base.sound),
    tuningId: known(c.tuningId, TUNINGS, base.tuningId),
    pianoChoices: choices(c.pianoChoices, slots.length),
    shapeChoices: choices(c.shapeChoices, slots.length),
  }
}

function validateBass(raw: unknown, path: string): SceneBass | null {
  if (raw === null || raw === undefined) return null
  const b = obj(raw, path)
  const base = defaultBass()
  const style: BassStyle = oneOf(b.style, BASS_STYLES, base.style)
  const options = isObj(b.options) ? b.options : {}
  const styleRhythm = STYLE_RHYTHMS[style]?.find((r) => r.id === options.styleRhythm)?.id ?? defaultStyleRhythm(style)
  return {
    style,
    rhythm: known(b.rhythm, RHYTHMS, base.rhythm),
    options: {
      jazz: flag(options.jazz, `${path}.options.jazz`, false),
      fill: flag(options.fill, `${path}.options.fill`, false),
      styleRhythm,
    },
    tuningId: known(b.tuningId, BASS_TUNINGS, base.tuningId),
    sound: known(b.sound, BASS_SOUNDS, base.sound),
    bars: (b.bars === undefined ? [] : list(b.bars, `${path}.bars`, MAX_SLOTS)).map((bar, i) => {
      const at = `${path}.bars[${i}]`
      const o = obj(bar, at)
      return {
        seed: whole(o.seed, `${at}.seed`, -(2 ** 31), 2 ** 31 - 1),
        locked: flag(o.locked, `${at}.locked`, false),
      }
    }),
  }
}

function validateEdits(x: unknown): SceneDrums['edits'] {
  if (!isObj(x)) return null
  const rows = {} as Record<DrumVoice, Hit[]>
  let steps = -1
  for (const voice of DRUM_VOICES) {
    const row = x[voice]
    const valid =
      Array.isArray(row) &&
      row.length >= 1 &&
      row.length <= MAX_DRUM_STEPS &&
      (steps < 0 || row.length === steps) &&
      row.every((h) => h === '.' || h === 'g' || h === 'x' || h === 'X')
    if (!valid) return null
    steps = row.length
    rows[voice] = row as Hit[]
  }
  return rows
}

function validateDrums(raw: unknown, path: string): SceneDrums | null {
  if (raw === null || raw === undefined) return null
  const d = obj(raw, path)
  const base = defaultDrums()
  return {
    pattern: known(d.pattern, DRUM_PATTERNS, base.pattern),
    kit: known(d.kit, DRUM_KITS, base.kit),
    edits: validateEdits(d.edits),
  }
}

function validateMelody(raw: unknown, path: string): SceneMelody | null {
  if (raw === null || raw === undefined) return null
  const m = obj(raw, path)
  const d = defaultMelody()
  const sets = Array.isArray(m.stringSets)
    ? [...new Set(m.stringSets.filter((s): s is number => Number.isInteger(s) && s >= 0 && s < STRING_SETS.length))]
    : []
  return {
    sound: known(m.sound, MELODY_SOUNDS, d.sound),
    rate: known(m.rate, IMPROV_RHYTHMS, d.rate),
    penta: flag(m.penta, `${path}.penta`, d.penta),
    follow: oneOf(m.follow, ['key', 'chord'] as const, d.follow),
    neckMode: oneOf(m.neckMode, ['scale', 'positions', 'triads'] as const, d.neckMode),
    position: whole(m.position, `${path}.position`, 0, 64, d.position),
    stringSets: sets.length > 0 ? sets : [...d.stringSets],
    triadView: oneOf(m.triadView, ['current', 'all'] as const, d.triadView),
    arp: known(m.arp, ARP_PATTERNS, d.arp),
    context: flag(m.context, `${path}.context`, d.context),
  }
}

// Lenient like the other modules: a value of the wrong kind falls back to the default, a number to its bounds.
const loose = (x: unknown, min: number, max: number, fallback: number) =>
  typeof x === 'number' && Number.isFinite(x) ? clamp(x, min, max) : fallback

const step = (x: unknown, steps: readonly number[], fallback: number) =>
  typeof x === 'number' && steps.includes(x) ? x : fallback

const bools = <K extends string>(x: unknown, keys: readonly K[], base: Record<K, boolean>): Record<K, boolean> => {
  const o = isObj(x) ? x : {}
  return Object.fromEntries(keys.map((k) => [k, typeof o[k] === 'boolean' ? o[k] : base[k]])) as Record<K, boolean>
}

const unit = (x: unknown, fallback: number) => loose(x, 0, 100, fallback)

function cycle(x: Obj, base: DroneCycle): DroneCycle {
  return {
    sync: typeof x.sync === 'boolean' ? x.sync : base.sync,
    bars: step(x.bars, BAR_STEPS, base.bars),
    seconds: loose(x.seconds, MIN_SECONDS, MAX_SECONDS, base.seconds),
  }
}

function point(x: unknown): Point | null {
  if (!Array.isArray(x) || x.length !== 2) return null
  const [a, b] = x
  return typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)
    ? [clamp(a, 0, 1), clamp(b, 0, 1)]
    : null
}

function validateDrone(raw: unknown, path: string, trackIds: Set<number>): SceneDrone | null {
  if (raw === null || raw === undefined) return null
  const d = obj(raw, path)
  const base = defaultDrone()
  const corners = isObj(d.corners) ? d.corners : {}
  const offsets = isObj(d.offsets) ? d.offsets : {}
  const route = isObj(d.path) ? d.path : {}
  const notes = isObj(d.notes) ? d.notes : {}
  const voices = Array.isArray(notes.voices) ? notes.voices : []
  const grain = isObj(d.grain) ? d.grain : {}
  const mods = isObj(d.mods) ? d.mods : {}
  const waves = Array.isArray(mods.waves) ? mods.waves : []
  const drift = isObj(mods.drift) ? mods.drift : {}
  const follow = isObj(mods.follow) ? mods.follow : {}
  const routes = Array.isArray(d.routes) ? d.routes : []
  const drawn = Array.isArray(route.drawn)
    ? route.drawn
        .slice(0, MAX_DRAW_POINTS)
        .map(point)
        .filter((p): p is Point => p !== null)
    : []
  const track = typeof grain.track === 'number' && trackIds.has(grain.track) ? grain.track : null
  const source = oneOf(grain.source, GRAIN_SOURCES, base.grain.source)
  const partials = Array.isArray(d.partials) ? d.partials : []
  return {
    preset: typeof d.preset === 'string' ? d.preset.slice(0, 40) : base.preset,
    corners: Object.fromEntries(
      DRONE_PARAMS.map((k) => {
        const c = corners[k]
        const fallback = base.corners[k]
        return [k, fallback.map((v, i) => unit(Array.isArray(c) ? c[i] : undefined, v)) as Corners]
      }),
    ) as SceneDrone['corners'],
    offsets: Object.fromEntries(
      DRONE_PARAMS.flatMap((k) => {
        const v = Math.round(loose(offsets[k], -100, 100, 0))
        return v === 0 ? [] : [[k, v]]
      }),
    ),
    puck: point(d.puck) ?? base.puck,
    path: {
      mode: oneOf(route.mode, DRONE_PATHS, base.path.mode),
      bars: step(route.bars, BAR_STEPS, base.path.bars),
      size: unit(route.size, base.path.size),
      drawn: drawn.length >= 2 ? drawn : null,
    },
    partials: base.partials.map((v, i) => unit(partials[i], v)).slice(0, PARTIALS),
    layers: bools(d.layers, DRONE_LAYERS, base.layers),
    locks: bools(d.locks, DRONE_LOCKS, base.locks),
    notes: {
      follow: oneOf(notes.follow, DRONE_FOLLOWS, base.notes.follow),
      voices: base.notes.voices.map((v, i) =>
        typeof voices[i] === 'boolean' ? voices[i] : v,
      ) as SceneDrone['notes']['voices'],
      octave: Math.round(loose(notes.octave, MIN_OCTAVE, MAX_OCTAVE, base.notes.octave)),
      glide: step(notes.glide, GLIDE_STEPS, base.notes.glide),
      fadeIn: step(notes.fadeIn, FADE_STEPS, base.notes.fadeIn),
      fadeOut: step(notes.fadeOut, FADE_STEPS, base.notes.fadeOut),
    },
    filter: oneOf(d.filter, FILTER_TYPES, base.filter),
    grain: source !== 'track' ? { source, track: null } : track === null ? base.grain : { source, track },
    mods: {
      waves: base.mods.waves.map((w, i): DroneWave => {
        const x = isObj(waves[i]) ? (waves[i] as Obj) : {}
        return { ...cycle(x, w), shape: oneOf(x.shape, WAVE_SHAPES, w.shape), skew: unit(x.skew, w.skew) }
      }) as SceneDrone['mods']['waves'],
      drift: { ...cycle(drift, base.mods.drift), smooth: unit(drift.smooth, base.mods.drift.smooth) },
      follow: {
        source: oneOf(follow.source, FOLLOW_SOURCES, base.mods.follow.source),
        rise: loose(follow.rise, MIN_RISE_MS, MAX_RISE_MS, base.mods.follow.rise),
        fall: loose(follow.fall, MIN_FALL_MS, MAX_FALL_MS, base.mods.follow.fall),
      },
    },
    routes: base.routes.map((_, i) => {
      const r = isObj(routes[i]) ? (routes[i] as Obj) : {}
      return Object.fromEntries(
        DRONE_DESTS.flatMap((k) => {
          const v = Math.round(loose(r[k], -100, 100, 0))
          return v === 0 ? [] : [[k, v]]
        }),
      )
    }) as DroneRoutes,
  }
}

function validateTrack(raw: unknown, path: string): MelodyTrack {
  const t = obj(raw, path)
  if (t.kind !== 'pianoRoll') fail(`${path}.kind`, 'unsupported track kind')
  const id = whole(t.id, `${path}.id`, 1, MAX_ID)
  const view = COMPACT_VIEWS.find((v) => v === t.compactView)
  const grid = ROLL_GRIDS.find((g) => g === t.grid && g !== DEFAULT_ROLL_GRID && Number.isInteger(g * STEPS_PER_BEAT))
  return {
    kind: 'pianoRoll',
    id,
    name: cleanName(text(t.name, `${path}.name`), defaultTrackName(id)),
    notes: list(t.notes, `${path}.notes`, MAX_NOTES).map((n, i) => {
      const at = `${path}.notes[${i}]`
      const note = obj(n, at)
      const velocity = loose(note.velocity, MIN_LEVEL, 1, 1)
      return {
        step: whole(note.step, `${at}.step`, 0, MAX_STEP),
        length: whole(note.length, `${at}.length`, 1, MAX_STEP),
        midi: whole(note.midi, `${at}.midi`, 0, 127),
        ...(velocity < 1 && { velocity }),
      }
    }),
    sound: known(t.sound, MELODY_SOUNDS, defaultMelody().sound),
    on: flag(t.on, `${path}.on`, true),
    transpose: whole(t.transpose, `${path}.transpose`, -48, 48, 0),
    ...(view && { compactView: view }),
    ...(grid && { grid }),
  }
}

function validateScene(raw: unknown, path: string): Scene {
  const s = obj(raw, path)
  const tracks = (s.tracks === undefined ? [] : list(s.tracks, `${path}.tracks`, MAX_TRACKS)).map((t, i) =>
    validateTrack(t, `${path}.tracks[${i}]`),
  )
  return {
    id: ident(s.id, `${path}.id`),
    gen: whole(s.gen, `${path}.gen`, 1, MAX_ID, GENERATOR_VERSION),
    meter: oneOf(s.meter, METER_IDS, DEFAULT_METER),
    chords: validateChords(s.chords, `${path}.chords`),
    bass: validateBass(s.bass, `${path}.bass`),
    drums: validateDrums(s.drums, `${path}.drums`),
    melody: validateMelody(s.melody, `${path}.melody`),
    drone: validateDrone(s.drone, `${path}.drone`, new Set(tracks.map((t) => t.id))),
    tracks,
  }
}

function validateFx(raw: unknown): FxSlot[] {
  const fx: FxSlot[] = []
  const ids = new Set<number>()
  for (const item of Array.isArray(raw) ? raw : []) {
    if (fx.length >= MAX_FX) break
    if (!isObj(item)) continue
    const type = FX_TYPES.find((t) => t === item.type)
    const { id } = item
    if (!type || typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > MAX_ID || ids.has(id)) continue
    if (type === 'reverb' && fx.some((s) => s.type === 'reverb')) continue
    ids.add(id)
    fx.push({ id, on: item.on !== false, type, params: sanitizeParams(type as FxType, item.params) } as FxSlot)
  }
  return fx
}

function validateChannel(raw: unknown, path: string): Channel {
  const c = obj(raw, path)
  return {
    volume: real(c.volume, `${path}.volume`, 0, 1.5),
    muted: flag(c.muted, `${path}.muted`, false),
    pan: c.pan === undefined ? 0 : real(c.pan, `${path}.pan`, -1, 1),
    fx: validateFx(c.fx),
  }
}

// A channel without an effect list comes from before the effects existed: it is replaced by the default channel.
const channelOrDefault = (raw: unknown, bus: Parameters<typeof defaultChannel>[0], path: string): Channel =>
  raw === undefined || raw === null || (isObj(raw) && !Array.isArray(raw.fx))
    ? defaultChannel(bus)
    : validateChannel(raw, path)

// Fixed buses fall back to the default channel, track buses without a track in the song are dropped.
function validateMix(raw: unknown, trackIds: Set<number>): Mix {
  const m = obj(raw, 'mix')
  const given = obj(m.channels, 'mix.channels')
  const channels = {} as Mix['channels']
  for (const bus of BUSES) channels[bus] = channelOrDefault(given[bus], bus, `mix.channels.${bus}`)
  for (const [key, value] of Object.entries(given)) {
    const id = /^track-(\d+)$/.exec(key)?.[1]
    if (id !== undefined && trackIds.has(Number(id))) {
      const bus = trackBus(Number(id))
      channels[bus] = channelOrDefault(value, bus, `mix.channels.${key}`)
    }
  }
  return {
    master: real(m.master, 'mix.master', 0, 1.5),
    masterMuted: flag(m.masterMuted, 'mix.masterMuted', false),
    channels,
  }
}

function build(raw: unknown): Song {
  const root = obj(raw, 'song')
  if (root.format !== SONG_FORMAT) fail('format', `expected "${SONG_FORMAT}"`)
  if (root.version !== SONG_VERSION) fail('version', `expected ${SONG_VERSION}`)

  const rawParts = list(root.parts, 'parts', MAX_PARTS)
  const rawScenes = obj(root.scenes, 'scenes')
  if (Object.keys(rawScenes).length > MAX_PARTS) fail('scenes', `too many scenes (max ${MAX_PARTS})`)

  const partIds = new Set<string>()
  const parts = rawParts.map((p, i): Part => {
    const at = `parts[${i}]`
    const part = obj(p, at)
    const id = ident(part.id, `${at}.id`)
    if (partIds.has(id)) fail(`${at}.id`, `duplicate part id "${id}"`)
    partIds.add(id)
    const sceneId = ident(part.sceneId, `${at}.sceneId`)
    if (!Object.hasOwn(rawScenes, sceneId)) fail(`${at}.sceneId`, `unknown scene "${sceneId}"`)
    return {
      id,
      name: cleanName(text(part.name, `${at}.name`), `Part ${i + 1}`),
      sceneId,
      repeat: clampRepeat(num(part.repeat, `${at}.repeat`)),
      ...(part.bpm === undefined ? {} : { bpm: clampBpm(num(part.bpm, `${at}.bpm`)) }),
    }
  })

  const scenes = new Map<string, Scene>()
  for (const { sceneId } of parts) {
    if (scenes.has(sceneId)) continue
    const scene = validateScene(rawScenes[sceneId], `scenes.${sceneId}`)
    if (scene.id !== sceneId) fail(`scenes.${sceneId}.id`, `expected "${sceneId}"`)
    scenes.set(sceneId, scene)
  }

  const trackIds = new Set<number>()
  for (const scene of scenes.values()) {
    for (const { id } of scene.tracks) {
      if (trackIds.has(id)) fail('scenes', `track id ${id} is used twice`)
      trackIds.add(id)
    }
  }

  return {
    format: SONG_FORMAT,
    version: SONG_VERSION,
    id: ident(root.id, 'id'),
    name: cleanName(text(root.name, 'name'), 'Untitled song'),
    bpm: clampBpm(num(root.bpm, 'bpm')),
    mix: validateMix(root.mix, trackIds),
    nextTrackId: Math.max(whole(root.nextTrackId, 'nextTrackId', 1, MAX_ID, 1), maxTrackId(scenes.values()) + 1),
    scenes: Object.fromEntries(scenes),
    parts,
  }
}

// Takes a song already migrated to the current version. Unknown catalog ids fall back to defaults,
// numbers are clamped to their bounds, anything structurally wrong is an error naming the path.
export function validateSong(raw: unknown): ValidateResult {
  try {
    return { ok: true, song: build(raw) }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message }
    throw e
  }
}

export interface ValidDraft {
  scene: Scene
  partId: string | null
  mix: Mix
}

export type DraftResult = ({ ok: true } & ValidDraft) | { ok: false; error: string }

// The mix of a stored draft keeps the channels of the draft tracks, which no song scene owns yet.
export function validateDraft(raw: unknown): DraftResult {
  try {
    const d = obj(raw, 'draft')
    const scene = validateScene(d.scene, 'scene')
    const partId = d.partId === null || d.partId === undefined ? null : ident(d.partId, 'partId')
    const mix = validateMix(d.mix, new Set(scene.tracks.map((t) => t.id)))
    return { ok: true, scene, partId, mix }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message }
    throw e
  }
}
