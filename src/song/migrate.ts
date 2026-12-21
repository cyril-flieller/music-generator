import { SONG_VERSION } from './types'

export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

// migrations[v] turns a version v file into a version v + 1 file.
// Version 1 to 2 added the effect list of a channel. The validator replaces a channel without one by its default,
// so the file goes through unchanged. Version 2 to 3 added the drone: a scene without one reads as null and the
// validator fills in the drone channel, so that file goes through unchanged too. Version 3 to 4 added the scene meter:
// a scene without one reads as 4/4, which the validator fills in, so that file goes through unchanged as well.
// Version 4 to 5 added the optional tempo of a part: a part without one plays at the song tempo, so that file goes
// through unchanged too. Version 5 to 6 moved the notes of a track from a grid of sixteenths to one of 32nds, so
// steps and lengths are doubled, and dropped their articulation: a note plays for exactly its length, so a staccato note
// becomes a note of half the length (at least one step) and a legato note keeps the one it has.
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function toThirtySeconds(note: unknown): unknown {
  if (!isObject(note)) return note
  const { articulation, ...rest } = note
  if (typeof rest.step !== 'number' || typeof rest.length !== 'number') return rest
  const length = rest.length * 2
  return {
    ...rest,
    step: rest.step * 2,
    length: articulation === 'staccato' ? Math.max(1, Math.round(length / 2)) : length,
  }
}

const noteGrid: Migration = (raw) => {
  if (!isObject(raw.scenes)) return raw
  const scenes = Object.fromEntries(
    Object.entries(raw.scenes).map(([id, scene]) => {
      if (!isObject(scene) || !Array.isArray(scene.tracks)) return [id, scene]
      const tracks = scene.tracks.map((track) =>
        isObject(track) && Array.isArray(track.notes) ? { ...track, notes: track.notes.map(toThirtySeconds) } : track,
      )
      return [id, { ...scene, tracks }]
    }),
  )
  return { ...raw, scenes }
}

export const migrations: Record<number, Migration> = {
  1: (raw) => raw,
  2: (raw) => raw,
  3: (raw) => raw,
  4: (raw) => raw,
  5: noteGrid,
}

export type MigrateResult = { ok: true; data: Record<string, unknown> } | { ok: false; error: string }

export function migrate(
  raw: unknown,
  { table = migrations, target = SONG_VERSION }: { table?: Record<number, Migration>; target?: number } = {},
): MigrateResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'This file is not a song.' }
  }
  let data = raw as Record<string, unknown>
  const { version } = data
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'This file has no valid version number.' }
  }
  if (version > target) {
    return {
      ok: false,
      error: `This song was saved by a newer version of the app (file version ${version}, this app reads up to ${target}). Update the app to open it.`,
    }
  }
  for (let v = version; v < target; v++) {
    const step = table[v]
    if (!step) return { ok: false, error: `No migration from song version ${v} to ${v + 1}.` }
    try {
      data = { ...step(data), version: v + 1 }
    } catch (e) {
      return {
        ok: false,
        error: `Migration from song version ${v} failed: ${e instanceof Error ? e.message : String(e)}`,
      }
    }
  }
  return { ok: true, data }
}
