import { Group, Text } from '@mantine/core'
import { useMemo } from 'react'
import type { DroneAction } from '../../song/actions'
import { DRONE_PRESETS } from '../../song/dronePresets'
import type { SceneDrone } from '../../song/types'
import { droneVoicing } from '../../theory/drone/voicing'
import { ModuleShell } from '../ModuleShell'
import { MoreMenu } from '../MoreMenu'
import { OptionSelect } from '../OptionSelect'
import { useScene } from '../sceneContext'
import { DroneBody } from './DroneBody'
import { DroneSummary } from './DroneSummary'

interface Props {
  drone: SceneDrone
  send: (action: DroneAction) => void
  // The drone clock in bars as heard now, or null when nothing sounds.
  bars: () => number | null
}

const PRESET_OPTIONS = DRONE_PRESETS.map((p) => ({ value: p.name, label: p.name }))

export function DroneSection({ drone, send, bars }: Props) {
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
          <MoreMenu width={260}>
            <Text fz="sm" c="dimmed">
              A preset sets the four textures at the corners of the pad. A slider moves one value away from the pad mix,
              and the pad still blends around it.
            </Text>
          </MoreMenu>
        </Group>
      }
    >
      <DroneBody drone={drone} send={send} bars={bars} voicings={voicings} />
    </ModuleShell>
  )
}
