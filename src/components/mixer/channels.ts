import { BUSES, trackBus, type Bus } from '../../audio'
import { MODULE_NAMES, trackLabel } from '../../song/names'
import type { PartId, Scene, Song } from '../../song/types'

export interface ChannelEntry {
  bus: Bus
  label: string
}

export interface ChannelGroup {
  // The part the tracks come from, null for the fixed channels and for the tracks of the open scene.
  partId: PartId | null
  label: string | null
  entries: ChannelEntry[]
}

export interface Inventory {
  groups: ChannelGroup[]
  all: ChannelEntry[]
}

type TrackLike = { id: number; name: string }

const trackEntry = (t: TrackLike): ChannelEntry => ({ bus: trackBus(t.id), label: trackLabel(t.name) })

interface Source {
  page: 'scene' | 'song'
  // The modules of the open scene. Only used on the scene page.
  modules: readonly string[]
  tracks: readonly TrackLike[]
  song: Pick<Song, 'parts' | 'scenes'>
}

// The channels the mixer lists. The scene page has what the open scene has. The song page has the fixed channels
// once, then the tracks of every part, grouped by part, each track in the first part that has it.
export function channelInventory({ page, modules, tracks, song }: Source): Inventory {
  if (page === 'scene') {
    const fixed = BUSES.filter((bus) => bus === 'chords' || modules.includes(bus)).map((bus) => ({
      bus,
      label: MODULE_NAMES[bus],
    }))
    const groups: ChannelGroup[] = [{ partId: null, label: null, entries: [...fixed, ...tracks.map(trackEntry)] }]
    return { groups, all: groups[0].entries }
  }
  // The drone channel only shows on the song page once a part uses it.
  const droned = song.parts.some((p) => song.scenes[p.sceneId]?.drone)
  const groups: ChannelGroup[] = [
    {
      partId: null,
      label: null,
      entries: BUSES.filter((bus) => bus !== 'drone' || droned).map((bus) => ({ bus, label: MODULE_NAMES[bus] })),
    },
  ]
  const seen = new Set<Bus>()
  for (const part of song.parts) {
    const scene = song.scenes[part.sceneId]
    const entries = (scene?.tracks ?? []).map(trackEntry).filter((e) => !seen.has(e.bus) && seen.add(e.bus))
    if (entries.length > 0) groups.push({ partId: part.id, label: part.name, entries })
  }
  return { groups, all: groups.flatMap((g) => g.entries) }
}

// Every track that the scene of the part plays, whichever group it is listed in.
export function playingBuses(song: Pick<Song, 'parts' | 'scenes'>, partId: PartId | null): ReadonlySet<Bus> {
  const part = partId === null ? undefined : song.parts.find((p) => p.id === partId)
  const scene: Scene | undefined = part && song.scenes[part.sceneId]
  return new Set((scene?.tracks ?? []).map((t) => trackBus(t.id)))
}
