import { clearSolo, getMix, setMix, subscribeMix, trackBus, type Mix } from '../audio'
import type { Action } from './actions'
import type { EditorState } from './reducer'
import { deepEqual } from '../util/deepEqual'
import { serializeSong, parseSong } from './serialization'
import {
  defaultStorage,
  draftBody,
  loadDraft,
  loadSong,
  saveDraft,
  saveSong,
  songBody,
  type StorageLike,
} from './storage'
import type { Song } from './types'

export const SAVE_DELAY_MS = 800

export type ErrorSource = 'load' | 'save' | 'import'

export type ImportResult = { ok: true; song: Song } | { ok: false; error: string }

export interface ExportedSong {
  blob: Blob
  filename: string
}

export interface MixEngine {
  getMix: () => Mix
  setMix: (mix: Mix) => void
  subscribeMix: (listener: () => void) => () => void
  clearSolo?: () => void
}

export interface PersistenceDeps {
  getState: () => EditorState
  dispatch: (action: Action) => void
  report: (source: ErrorSource, message: string | null) => void
  storage?: () => StorageLike | null
  engine?: MixEngine
  delay?: number
  now?: () => number
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export function createPersistence({
  getState,
  dispatch,
  report,
  storage = defaultStorage,
  engine = { getMix, setMix, subscribeMix, clearSolo },
  delay = SAVE_DELAY_MS,
  now = Date.now,
}: PersistenceDeps) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let busy = false
  let lastSong: string | null = null
  let lastDraft: string | null = null
  let seenMix = getState().song.mix

  const cancel = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function flush() {
    cancel()
    if (busy) return
    const { song, editor } = getState()
    const target = storage()
    const failures: string[] = []
    let attempted = false
    const songText = songBody(song)
    if (songText !== lastSong) {
      attempted = true
      const saved = saveSong(song, target, now())
      if (saved.ok) lastSong = songText
      else failures.push(saved.error)
    }
    const draftText = draftBody(editor, song.mix)
    if (draftText !== lastDraft) {
      attempted = true
      const saved = saveDraft(editor, song.mix, target, now())
      if (saved.ok) lastDraft = draftText
      else failures.push(saved.error)
    }
    if (attempted) report('save', failures[0] ?? null)
  }

  function schedule() {
    cancel()
    if (busy) return
    timer = setTimeout(flush, delay)
  }

  function load() {
    busy = true
    cancel()
    try {
      const target = storage()
      const song = loadSong(target)
      const draft = loadDraft(target)
      const errors = [song, draft].flatMap((r) => (r.status === 'invalid' ? [r.error] : []))
      report('load', errors.length > 0 ? errors.join(' ') : null)

      const current = getState()
      const stored = song.status === 'ok' ? song.value : null
      const storedDraft = draft.status === 'ok' ? draft.value : null
      const mix = storedDraft
        ? { ...storedDraft.mix, channels: { ...stored?.mix.channels, ...storedDraft.mix.channels } }
        : stored?.mix
      if (mix) {
        engine.clearSolo?.()
        engine.setMix(mix)
        const next: Song = { ...(stored ?? current.song), mix: engine.getMix() }
        const partId = storedDraft && next.parts.some((p) => p.id === storedDraft.partId) ? storedDraft.partId : null
        dispatch({ type: 'workspace/load', song: next, draft: storedDraft?.scene ?? null, partId })
        lastSong = songBody(next)
        lastDraft = draftBody({ draft: storedDraft?.scene ?? current.editor.draft, partId }, next.mix)
      } else {
        lastSong = songBody(current.song)
        lastDraft = draftBody(current.editor, current.song.mix)
      }
    } finally {
      busy = false
    }
  }

  // The other way round: a reducer that edits song.mix (a part copied with its track channels) is pushed into the engine.
  function syncMix(mix: Mix) {
    if (mix === seenMix) return
    seenMix = mix
    if (!busy && !deepEqual(mix, engine.getMix())) engine.setMix(mix)
  }

  function importSong(text: string): ImportResult {
    const parsed = parseSong(text)
    if (!parsed.ok) {
      report('import', parsed.error)
      return parsed
    }
    busy = true
    cancel()
    try {
      const first = parsed.song.parts[0]
      const scene = first ? parsed.song.scenes[first.sceneId] : undefined
      const channels = { ...parsed.song.mix.channels }
      if (!scene) {
        // The draft stays, so its tracks keep their channel strips.
        const live = engine.getMix().channels
        for (const { id } of getState().editor.draft.tracks) {
          const channel = live[trackBus(id)]
          if (channel) channels[trackBus(id)] = channel
        }
      }
      engine.clearSolo?.()
      engine.setMix({ ...parsed.song.mix, channels })
      const song: Song = { ...parsed.song, mix: engine.getMix() }
      dispatch({ type: 'workspace/load', song, draft: scene ?? null, partId: scene ? first.id : null })
      report('import', null)
      return { ok: true, song }
    } finally {
      busy = false
    }
  }

  function exportSong(): ExportedSong {
    const { song } = getState()
    return {
      blob: new Blob([serializeSong(song)], { type: 'application/json' }),
      filename: `${slug(song.name) || 'song'}.json`,
    }
  }

  // Subscribes to the engine mix and the page lifecycle. Returns the cleanup, which saves what is pending.
  function start() {
    const off = engine.subscribeMix(() => {
      if (!busy) dispatch({ type: 'song/mix', mix: engine.getMix() })
    })
    const hidden = () => {
      if (globalThis.document?.visibilityState === 'hidden') flush()
    }
    globalThis.document?.addEventListener('visibilitychange', hidden)
    globalThis.addEventListener?.('pagehide', flush)
    return () => {
      off()
      globalThis.document?.removeEventListener('visibilitychange', hidden)
      globalThis.removeEventListener?.('pagehide', flush)
      if (timer !== null) flush()
    }
  }

  return { start, load, schedule, flush, syncMix, importSong, exportSong }
}

export type Persistence = ReturnType<typeof createPersistence>
