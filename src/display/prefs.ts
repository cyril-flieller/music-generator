import { COMPACT_VIEWS, type CompactView } from '../audio/transport'
import { defaultStorage, type StorageLike } from '../song/storage'
import { deepEqual } from '../util/deepEqual'
import { NOTE_COLORS, type NoteColors } from './tones'

export const PREFS_KEY = 'music-generator:prefs'
export const PREFS_FORMAT = 'music-generator-prefs'
export const PREFS_VERSION = 1

// The colour scheme, by the names Mantine uses: auto follows the system.
export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

export interface Prefs {
  noteColors: NoteColors
  theme: Theme
  // How a piano roll track is drawn in its collapsed module, unless the track chooses its own.
  rollView: CompactView
}

export const DEFAULT_PREFS: Prefs = { noteColors: 'chord', theme: 'auto', rollView: 'roll' }

const isNoteColors = (v: unknown): v is NoteColors => NOTE_COLORS.some((c) => c === v)
const isTheme = (v: unknown): v is Theme => THEMES.some((t) => t === v)
const isView = (v: unknown): v is CompactView => COMPACT_VIEWS.some((c) => c === v)

// Anything that is not a valid stored envelope of this version gives the defaults, a field at a time.
export function parsePrefs(text: string | null): Prefs {
  if (text === null) return DEFAULT_PREFS
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return DEFAULT_PREFS
  }
  if (typeof raw !== 'object' || raw === null) return DEFAULT_PREFS
  const envelope = raw as Record<string, unknown>
  const { version, prefs } = envelope
  if (envelope.format !== PREFS_FORMAT || typeof version !== 'number' || version < 1 || version > PREFS_VERSION)
    return DEFAULT_PREFS
  const stored = typeof prefs === 'object' && prefs !== null ? (prefs as Record<string, unknown>) : {}
  return {
    noteColors: isNoteColors(stored.noteColors) ? stored.noteColors : DEFAULT_PREFS.noteColors,
    theme: isTheme(stored.theme) ? stored.theme : DEFAULT_PREFS.theme,
    rollView: isView(stored.rollView) ? stored.rollView : DEFAULT_PREFS.rollView,
  }
}

export interface PrefsStore {
  get: () => Prefs
  set: (patch: Partial<Prefs>) => void
  subscribe: (listener: () => void) => () => void
}

// Display preferences live apart from the song and the draft: they are not exported, not undoable and not part of
// the unsaved changes. Without storage they last until the page closes.
export function createPrefsStore(storage: StorageLike | null = defaultStorage()): PrefsStore {
  const read = () => {
    try {
      return parsePrefs(storage?.getItem(PREFS_KEY) ?? null)
    } catch {
      return DEFAULT_PREFS
    }
  }
  let current = read()
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    set: (patch) => {
      const next = { ...current, ...patch }
      if (deepEqual(next, current)) return
      current = next
      try {
        storage?.setItem(PREFS_KEY, JSON.stringify({ format: PREFS_FORMAT, version: PREFS_VERSION, prefs: current }))
      } catch {
        // The choice still holds for this session.
      }
      listeners.forEach((l) => l())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

let shared: PrefsStore | undefined
export const prefsStore = (): PrefsStore => (shared ??= createPrefsStore())
