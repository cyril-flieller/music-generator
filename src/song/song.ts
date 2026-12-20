import { DEFAULT_MIX, trackBus } from '../audio/fx'
import { cloneScene, maxTrackId, sceneBeats, uuid } from './scene'
import {
  MAX_BPM,
  MAX_NAME,
  MAX_REPEAT,
  MIN_BPM,
  MIN_REPEAT,
  SONG_FORMAT,
  SONG_VERSION,
  type IdFn,
  type Part,
  type PartId,
  type Scene,
  type Song,
} from './types'

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export const clampBpm = (bpm: number) => (Number.isFinite(bpm) ? clamp(Math.round(bpm), MIN_BPM, MAX_BPM) : 90)

export const clampRepeat = (repeat: number) =>
  Number.isFinite(repeat) ? clamp(Math.round(repeat), MIN_REPEAT, MAX_REPEAT) : MIN_REPEAT

export const cleanName = (name: string, fallback: string) => name.trim().slice(0, MAX_NAME) || fallback

export function newSong(newId: IdFn = uuid, name = 'Untitled song'): Song {
  return {
    format: SONG_FORMAT,
    version: SONG_VERSION,
    id: newId(),
    name: cleanName(name, 'Untitled song'),
    bpm: 90,
    mix: structuredClone(DEFAULT_MIX),
    nextTrackId: 1,
    scenes: {},
    parts: [],
  }
}

function insertAfter(parts: Part[], part: Part, afterPartId?: PartId | null): Part[] {
  const at = afterPartId ? parts.findIndex((p) => p.id === afterPartId) : -1
  return at < 0 ? [...parts, part] : [...parts.slice(0, at + 1), part, ...parts.slice(at + 1)]
}

// Channels of tracks that no scene references any more are dropped from the mix.
function dropChannels(song: Song, trackIds: number[]): Song {
  const kept = new Set(Object.values(song.scenes).flatMap((s) => s.tracks.map((t) => t.id)))
  const gone = trackIds.filter((id) => !kept.has(id)).map(trackBus)
  if (gone.length === 0) return song
  const channels = Object.fromEntries(
    Object.entries(song.mix.channels).filter(([bus]) => !(gone as string[]).includes(bus)),
  ) as Song['mix']['channels']
  return { ...song, mix: { ...song.mix, channels } }
}

const trackIdsOf = (scene: Scene | undefined) => scene?.tracks.map((t) => t.id) ?? []

export function saveAsPart(
  song: Song,
  scene: Scene,
  name: string,
  afterPartId?: PartId | null,
  newId: IdFn = uuid,
): { song: Song; part: Part } {
  const cloned = cloneScene(scene, song, newId)
  const part: Part = {
    id: newId(),
    name: cleanName(name, `Part ${song.parts.length + 1}`),
    sceneId: cloned.scene.id,
    repeat: MIN_REPEAT,
  }
  return {
    part,
    song: {
      ...cloned.song,
      scenes: { ...cloned.song.scenes, [cloned.scene.id]: cloned.scene },
      parts: insertAfter(cloned.song.parts, part, afterPartId),
    },
  }
}

export function duplicatePart(song: Song, partId: PartId, newId: IdFn = uuid): { song: Song; part: Part } | null {
  const source = song.parts.find((p) => p.id === partId)
  const scene = source && song.scenes[source.sceneId]
  if (!source || !scene) return null
  const saved = saveAsPart(song, scene, cleanName(`${source.name} copy`, source.name), partId, newId)
  const part: Part = { ...saved.part, repeat: source.repeat, ...(source.bpm === undefined ? {} : { bpm: source.bpm }) }
  return { part, song: { ...saved.song, parts: saved.song.parts.map((p) => (p.id === part.id ? part : p)) } }
}

// The scene is shared by every part that points at it, so a linked duplicate follows the edit.
export function updatePart(song: Song, partId: PartId, scene: Scene): Song {
  const part = song.parts.find((p) => p.id === partId)
  if (!part) return song
  const previous = trackIdsOf(song.scenes[part.sceneId])
  const next = structuredClone({ ...scene, id: part.sceneId })
  const updated: Song = {
    ...song,
    nextTrackId: Math.max(song.nextTrackId, maxTrackId([next]) + 1),
    scenes: { ...song.scenes, [part.sceneId]: next },
  }
  return dropChannels(updated, previous)
}

export function removePart(song: Song, partId: PartId): Song {
  const part = song.parts.find((p) => p.id === partId)
  if (!part) return song
  const parts = song.parts.filter((p) => p.id !== partId)
  if (parts.some((p) => p.sceneId === part.sceneId)) return { ...song, parts }
  const previous = trackIdsOf(song.scenes[part.sceneId])
  const { [part.sceneId]: _removed, ...scenes } = song.scenes
  return dropChannels({ ...song, parts, scenes }, previous)
}

export function movePart(song: Song, partId: PartId, toIndex: number): Song {
  const from = song.parts.findIndex((p) => p.id === partId)
  if (from < 0 || !Number.isFinite(toIndex)) return song
  const to = clamp(Math.trunc(toIndex), 0, song.parts.length - 1)
  if (to === from) return song
  const parts = [...song.parts]
  const [part] = parts.splice(from, 1)
  parts.splice(to, 0, part)
  return { ...song, parts }
}

const mapPart = (song: Song, partId: PartId, change: (part: Part) => Part): Song =>
  song.parts.some((p) => p.id === partId)
    ? { ...song, parts: song.parts.map((p) => (p.id === partId ? change(p) : p)) }
    : song

export const renamePart = (song: Song, partId: PartId, name: string): Song =>
  mapPart(song, partId, (p) => ({ ...p, name: cleanName(name, p.name) }))

export const setRepeat = (song: Song, partId: PartId, repeat: number): Song =>
  mapPart(song, partId, (p) => ({ ...p, repeat: clampRepeat(repeat) }))

export const setPartBpm = (song: Song, partId: PartId, bpm: number | null): Song =>
  mapPart(song, partId, ({ bpm: _previous, ...p }) => (bpm === null ? p : { ...p, bpm: clampBpm(bpm) }))

export const partBpm = (part: Part, song: Pick<Song, 'bpm'>): number => part.bpm ?? song.bpm

// Length in beats of the whole song, each part counted as many times as it repeats.
export function songDuration(song: Song): number {
  return song.parts.reduce((sum, part) => {
    const scene = song.scenes[part.sceneId]
    return scene ? sum + sceneBeats(scene) * part.repeat : sum
  }, 0)
}

// Length in seconds of the whole song, each part counted as many times as it repeats at its own tempo.
export function songSeconds(song: Song): number {
  return song.parts.reduce((sum, part) => {
    const scene = song.scenes[part.sceneId]
    return scene ? sum + (sceneBeats(scene) * part.repeat * 60) / partBpm(part, song) : sum
  }, 0)
}
