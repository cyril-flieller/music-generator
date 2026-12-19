import type { Mix } from '../audio/fx'
import { parseSong } from './serialization'
import { validateDraft } from './validate'
import type { Editor, PartId, Scene, Song } from './types'

export const SONG_KEY = 'music-generator:song'
export const DRAFT_KEY = 'music-generator:draft'

export const STORE_FORMAT = 'music-generator-store'
export const STORE_VERSION = 1

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface StoredDraft {
  scene: Scene
  partId: PartId | null
  mix: Mix
}

export type SaveResult = { ok: true } | { ok: false; error: string }

export type LoadResult<T> =
  { status: 'empty' } | { status: 'ok'; value: T; savedAt: number } | { status: 'invalid'; error: string }

type Kind = 'song' | 'draft'

const KEYS: Record<Kind, string> = { song: SONG_KEY, draft: DRAFT_KEY }

// What gets stored apart from the envelope. Two saves of the same content give the same body.
export const songBody = (song: Song): string => JSON.stringify({ song })

export const draftBody = (editor: Editor, mix: Mix): string =>
  JSON.stringify({ scene: editor.draft, partId: editor.partId, mix })

// Reading window.localStorage itself throws in some private modes.
export function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function write(kind: Kind, body: string, storage: StorageLike | null, now: number): SaveResult {
  if (!storage) return { ok: false, error: 'Browser storage is not available, changes are not saved.' }
  const head = JSON.stringify({ format: STORE_FORMAT, kind, version: STORE_VERSION, savedAt: now })
  try {
    storage.setItem(KEYS[kind], `${head.slice(0, -1)},${body.slice(1)}`)
  } catch (e) {
    return { ok: false, error: `Could not save to browser storage (${message(e)}). Export the song to keep it.` }
  }
  return { ok: true }
}

type Opened = { ok: true; envelope: Record<string, unknown>; savedAt: number } | { ok: false; error: string } | null

function open(kind: Kind, storage: StorageLike | null): Opened {
  if (!storage) return null
  let text: string | null
  try {
    text = storage.getItem(KEYS[kind])
  } catch (e) {
    return { ok: false, error: `Could not read browser storage (${message(e)}).` }
  }
  if (text === null) return null
  const label = kind === 'song' ? 'saved song' : 'saved draft'
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: `The ${label} is corrupted and was ignored.` }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: `The ${label} is corrupted and was ignored.` }
  }
  const envelope = raw as Record<string, unknown>
  if (envelope.format !== STORE_FORMAT || envelope.kind !== kind) {
    return { ok: false, error: `The ${label} has an unknown format and was ignored.` }
  }
  const { version } = envelope
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: `The ${label} has no valid version and was ignored.` }
  }
  if (version > STORE_VERSION) {
    return {
      ok: false,
      error: `The ${label} comes from a newer version of the app (storage version ${version}, this app reads up to ${STORE_VERSION}) and was ignored.`,
    }
  }
  const savedAt = typeof envelope.savedAt === 'number' && Number.isFinite(envelope.savedAt) ? envelope.savedAt : 0
  return { ok: true, envelope, savedAt }
}

export function saveSong(song: Song, storage: StorageLike | null = defaultStorage(), now = Date.now()): SaveResult {
  return write('song', songBody(song), storage, now)
}

export function loadSong(storage: StorageLike | null = defaultStorage()): LoadResult<Song> {
  const opened = open('song', storage)
  if (!opened) return { status: 'empty' }
  if (!opened.ok) return { status: 'invalid', error: opened.error }
  const parsed = parseSong(JSON.stringify(opened.envelope.song ?? null))
  return parsed.ok
    ? { status: 'ok', value: parsed.song, savedAt: opened.savedAt }
    : { status: 'invalid', error: `The saved song was ignored. ${parsed.error}` }
}

export function saveDraft(
  editor: Editor,
  mix: Mix,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): SaveResult {
  return write('draft', draftBody(editor, mix), storage, now)
}

export function loadDraft(storage: StorageLike | null = defaultStorage()): LoadResult<StoredDraft> {
  const opened = open('draft', storage)
  if (!opened) return { status: 'empty' }
  if (!opened.ok) return { status: 'invalid', error: opened.error }
  const { scene, partId, mix } = opened.envelope
  const valid = validateDraft({ scene, partId, mix })
  return valid.ok
    ? { status: 'ok', value: { scene: valid.scene, partId: valid.partId, mix: valid.mix }, savedAt: opened.savedAt }
    : { status: 'invalid', error: `The saved draft was ignored. ${valid.error}` }
}
