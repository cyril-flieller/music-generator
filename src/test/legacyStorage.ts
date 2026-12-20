import type { Mix } from '../audio/fx'
import { draftBody, songBody } from '../song/entry'
import { DRAFT_KEY, SONG_KEY, STORE_FORMAT, STORE_VERSION, type StorageLike } from '../song/storage'
import type { Editor, Song } from '../song/types'

type Kind = 'song' | 'draft'

const KEYS: Record<Kind, string> = { song: SONG_KEY, draft: DRAFT_KEY }

// Writes what the app stored in localStorage before the library existed.
function write(kind: Kind, body: string, storage: StorageLike, now: number) {
  const head = JSON.stringify({ format: STORE_FORMAT, kind, version: STORE_VERSION, savedAt: now })
  storage.setItem(KEYS[kind], `${head.slice(0, -1)},${body.slice(1)}`)
}

export const saveSong = (song: Song, storage: StorageLike, now = Date.now()) =>
  write('song', songBody(song), storage, now)

export const saveDraft = (editor: Editor, mix: Mix, storage: StorageLike, now = Date.now()) =>
  write('draft', draftBody(editor, mix), storage, now)
