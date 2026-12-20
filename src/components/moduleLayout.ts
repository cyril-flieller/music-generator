import { createContext } from 'react'
import { MODULE_NAMES, trackLabel } from '../song/names'

export type BaseModuleKey = 'chords' | 'bass' | 'drums' | 'melody' | 'drone'
// Every melody track is a module of its own.
export type ModuleKey = BaseModuleKey | `track:${number}`

export const trackKey = (id: number): ModuleKey => `track:${id}`
export const trackIdOf = (key: ModuleKey): number | null => (key.startsWith('track:') ? Number(key.slice(6)) : null)

// The modules of a scene in page order, and the title each one carries.
export function listModules(
  scene: { drums: unknown; bass: unknown; melody: unknown; drone: unknown },
  tracks: readonly { id: number; name: string }[],
) {
  const present: ModuleKey[] = [
    'chords',
    ...(scene.drums ? (['drums'] as const) : []),
    ...(scene.bass ? (['bass'] as const) : []),
    ...(scene.melody ? (['melody'] as const) : []),
    ...(scene.drone ? (['drone'] as const) : []),
    ...tracks.map((t) => trackKey(t.id)),
  ]
  const titles: Record<string, string> = {
    ...MODULE_NAMES,
    ...Object.fromEntries(tracks.map((t) => [trackKey(t.id), trackLabel(t.name)])),
  }
  return { present, titles }
}

export interface ModuleLayout {
  // The module that owns the whole page, or null. The other modules are not shown then.
  focus: ModuleKey | null
  setFocus: (key: ModuleKey | null) => void
  // The modules open in place. Several can be open at once.
  expanded: ReadonlySet<ModuleKey>
  toggle: (key: ModuleKey) => void
  remove: (key: ModuleKey) => void
}

export const ModuleLayoutContext = createContext<ModuleLayout>({
  focus: null,
  setFocus: () => {},
  expanded: new Set(),
  toggle: () => {},
  remove: () => {},
})

// Set by an open module that can be removed: its More menu ends with the red remove entry.
export const RemoveContext = createContext<{ label: string; run: () => void } | null>(null)
