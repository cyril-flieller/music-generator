import { IconMusic, IconPiano, IconWaveSine, type Icon } from '@tabler/icons-react'
import { isTrackBus } from '../audio/fx'
import type { Bus } from '../audio'
import { IconBassHeadstock, IconPianoRoll, IconSnareDrum } from './instrumentIcons'
import { trackIdOf, type ModuleKey } from './moduleLayout'

export type ModuleKind = 'chords' | 'bass' | 'drums' | 'melody' | 'drone' | 'track'

// One icon per kind of module, used by the scene page, the song page and the mixer.
export const MODULE_ICONS: Record<ModuleKind, Icon> = {
  chords: IconPiano,
  bass: IconBassHeadstock,
  drums: IconSnareDrum,
  melody: IconMusic,
  drone: IconWaveSine,
  track: IconPianoRoll,
}

export const kindOfBus = (bus: Bus): ModuleKind => (isTrackBus(bus) ? 'track' : bus)
export const kindOfModule = (key: ModuleKey): ModuleKind => (trackIdOf(key) === null ? (key as ModuleKind) : 'track')
