import { Group, Text } from '@mantine/core'
import { IconWand } from '@tabler/icons-react'
import { useMemo } from 'react'
import { randomSeed, type DroneAction } from '../../song/actions'
import { DRONE_PRESETS } from '../../song/dronePresets'
import type { SceneDrone } from '../../song/types'
import { droneVoicing } from '../../theory/drone/voicing'
import { ModuleShell } from '../ModuleShell'
import { MoreMenu } from '../MoreMenu'
import { OptionSelect } from '../OptionSelect'
import { ResponsiveButton } from '../ResponsiveButton'
import { useScene } from '../sceneContext'
import type { DroneView } from './context'
import { DroneBody } from './DroneBody'
import { DroneSummary } from './DroneSummary'

interface Props {
  drone: SceneDrone
  send: (action: DroneAction) => void
  // The drone clock in bars as heard now, or null when nothing sounds.
  bars: () => number | null
  bpm: number
  tracks: DroneView['tracks']
}

const PRESET_OPTIONS = DRONE_PRESETS.map((p) => ({ value: p.name, label: p.name }))

export function DroneSection({ drone, send, bars, bpm, tracks }: Props) {
  const { chords, scale } = useScene()
  const { follow, octave } = drone.notes
  const voicings = useMemo(() => droneVoicing(follow, scale, chords, octave), [follow, scale, chords, octave])
  return (
    <ModuleShell
      id="drone"
      summary={<DroneSummary drone={drone} voicings={voicings} />}
      channel={{ bus: 'drone', label: 'Drone' }}
      aside={
        <Group gap="sm">
          <OptionSelect
            w={190}
            size="xs"
            classNames={{ input: 'drone-select' }}
            aria-label="Drone preset"
            data={PRESET_OPTIONS}
            value={drone.preset}
            onChange={(name) => send({ type: 'drone/preset', name })}
          />
          <ResponsiveButton
            label="Vary unlocked in Drone"
            text="Vary unlocked"
            icon={IconWand}
            compact
            size="lg"
            className="drone-vary"
            onClick={() => send({ type: 'drone/vary', seed: randomSeed() })}
          />
          <MoreMenu width={260}>
            <Text fz="sm" c="dimmed">
              A preset sets the four textures at the corners of the pad. A slider moves one value away from the pad mix,
              and the pad still blends around it.
            </Text>
            <Text fz="sm" c="dimmed">
              Vary changes the retouches, the partials, the modulators and their routes. It keeps the pad point, the
              textures, the notes, the layer switches and anything locked.
            </Text>
          </MoreMenu>
        </Group>
      }
    >
      <DroneBody drone={drone} send={send} bars={bars} voicings={voicings} bpm={bpm} tracks={tracks} />
    </ModuleShell>
  )
}
