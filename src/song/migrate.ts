import { SONG_VERSION } from './types'

export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>

// migrations[v] turns a version v file into a version v + 1 file.
// Version 1 to 2 added the effect list of a channel. The validator replaces a channel without one by its default,
// so the file goes through unchanged. Version 2 to 3 added the drone: a scene without one reads as null and the
// validator fills in the drone channel, so that file goes through unchanged too. Version 3 to 4 added the scene meter:
// a scene without one reads as 4/4, which the validator fills in, so that file goes through unchanged as well.
// Version 4 to 5 added the optional tempo of a part: a part without one plays at the song tempo, so that file goes
// through unchanged too.
export const migrations: Record<number, Migration> = {
  1: (raw) => raw,
  2: (raw) => raw,
  3: (raw) => raw,
  4: (raw) => raw,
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
