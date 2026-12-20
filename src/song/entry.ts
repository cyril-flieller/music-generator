import type { Mix } from '../audio/fx'
import { parseSong } from './serialization'
import { MAX_FILE_CHARS, type Editor, type PartId, type Scene, type Song } from './types'
import { validateDraft } from './validate'

export const ENTRY_FORMAT = 'music-generator-entry'
export const ENTRY_VERSION = 1

export const LIBRARY_FORMAT = 'music-generator-library'
export const LIBRARY_VERSION = 1

const MAX_LIBRARY_CHARS = MAX_FILE_CHARS * 20
const MAX_LIBRARY_SONGS = 500

export interface StoredDraft {
  scene: Scene
  partId: PartId | null
  mix: Mix
}

// A library entry as it sits in the store. The song and the draft are validated again on the way out.
export interface EntryRecord {
  format: typeof ENTRY_FORMAT
  version: number
  id: string
  name: string
  updatedAt: number
  song: unknown
  draft: unknown
}

export interface LibrarySummary {
  id: string
  name: string
  updatedAt: number
}

// What autosave compares. Two saves of the same content give the same text.
export const songBody = (song: Song): string => JSON.stringify({ song })

export const draftBody = (editor: Editor, mix: Mix): string =>
  JSON.stringify({ scene: editor.draft, partId: editor.partId, mix })

export const summaryOf = ({ id, name, updatedAt }: EntryRecord): LibrarySummary => ({ id, name, updatedAt })

export function encodeEntry(entry: {
  id: string
  song: Song
  draft: StoredDraft | null
  updatedAt: number
}): EntryRecord {
  const { id, song, draft, updatedAt } = entry
  return {
    format: ENTRY_FORMAT,
    version: ENTRY_VERSION,
    id,
    name: song.name,
    updatedAt,
    song,
    draft: draft && { scene: draft.scene, partId: draft.partId, mix: draft.mix },
  }
}

export type DecodedEntry =
  | { ok: true; song: Song; draft: StoredDraft | null; draftError: string | null; updatedAt: number }
  | { ok: false; error: string }

export function decodeEntry(raw: unknown): DecodedEntry {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'A saved song is corrupted and was ignored.' }
  }
  const record = raw as Record<string, unknown>
  const label = typeof record.name === 'string' ? `The saved song "${record.name}"` : 'A saved song'
  if (record.format !== ENTRY_FORMAT) return { ok: false, error: `${label} has an unknown format and was ignored.` }
  const { version } = record
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: `${label} has no valid version and was ignored.` }
  }
  if (version > ENTRY_VERSION) {
    return {
      ok: false,
      error: `${label} comes from a newer version of the app (storage version ${version}, this app reads up to ${ENTRY_VERSION}) and was ignored.`,
    }
  }
  const parsed = parseSong(JSON.stringify(record.song ?? null))
  if (!parsed.ok) return { ok: false, error: `${label} was ignored. ${parsed.error}` }
  const updatedAt = typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt) ? record.updatedAt : 0
  if (record.draft === null || record.draft === undefined) {
    return { ok: true, song: parsed.song, draft: null, draftError: null, updatedAt }
  }
  const valid = validateDraft(record.draft)
  if (!valid.ok) {
    return {
      ok: true,
      song: parsed.song,
      draft: null,
      draftError: `The saved draft of "${parsed.song.name}" was ignored. ${valid.error}`,
      updatedAt,
    }
  }
  return {
    ok: true,
    song: parsed.song,
    draft: { scene: valid.scene, partId: valid.partId, mix: valid.mix },
    draftError: null,
    updatedAt,
  }
}

export const serializeLibrary = (songs: Song[]): string =>
  JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, songs }, null, 2)

export type ParsedImport = { ok: true; songs: Song[]; skipped: string[] } | { ok: false; error: string }

// A song file holds one song, a library file holds many. Songs that fail validation are skipped and reported.
export function parseImport(text: string): ParsedImport {
  if (text.length > MAX_LIBRARY_CHARS) return { ok: false, error: 'This file is too large to be a song.' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  const isLibrary =
    typeof raw === 'object' && raw !== null && (raw as Record<string, unknown>).format === LIBRARY_FORMAT
  if (!isLibrary) {
    const parsed = parseSong(text)
    return parsed.ok ? { ok: true, songs: [parsed.song], skipped: [] } : parsed
  }
  const { version, songs } = raw as Record<string, unknown>
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'This library file has no valid version.' }
  }
  if (version > LIBRARY_VERSION) {
    return {
      ok: false,
      error: `This library file comes from a newer version of the app (file version ${version}, this app reads up to ${LIBRARY_VERSION}).`,
    }
  }
  if (!Array.isArray(songs)) return { ok: false, error: 'This library file has no songs.' }
  if (songs.length > MAX_LIBRARY_SONGS) {
    return { ok: false, error: `This library file holds more than ${MAX_LIBRARY_SONGS} songs.` }
  }
  const valid: Song[] = []
  const skipped: string[] = []
  songs.forEach((item, index) => {
    const parsed = parseSong(JSON.stringify(item ?? null))
    if (parsed.ok) valid.push(parsed.song)
    else skipped.push(`Song ${index + 1}: ${parsed.error}`)
  })
  if (valid.length === 0) return { ok: false, error: skipped[0] ?? 'This library file has no songs.' }
  return { ok: true, songs: valid, skipped }
}
