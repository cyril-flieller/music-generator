import { IconLock, IconLockOpen } from '@tabler/icons-react'
import type { DroneLock } from '../../theory/droneTypes'
import { ToolButton } from '../ToolButton'
import { useDrone } from './context'

// What Vary leaves alone when a lock is on, in the words of the label.
const KEEPS: Record<DroneLock, string> = {
  swarm: 'its level, voices, detune and shape',
  harmonics: 'its partials, level, tilt and stretch',
  grain: 'its level, size, density and scatter',
  air: 'its level, color and flutter',
  filter: 'its cutoff, resonance and drive',
  notes: 'the width',
  motion: 'the modulators and their routes',
}

const NAMES: Record<DroneLock, string> = {
  swarm: 'Swarm',
  harmonics: 'Harmonics',
  grain: 'Grain',
  air: 'Air',
  filter: 'Filter',
  notes: 'Notes',
  motion: 'Motion',
}

// Keeps a layer, the notes or the motion as they are when Vary changes the rest.
export function LockButton({ lock }: { lock: DroneLock }) {
  const { drone, send } = useDrone()
  const locked = drone.locks[lock]
  return (
    <ToolButton
      label={`Lock ${NAMES[lock]}: Vary keeps ${KEEPS[lock]}`}
      tip={locked ? `${NAMES[lock]} is locked` : `Lock ${NAMES[lock]}`}
      icon={locked ? IconLock : IconLockOpen}
      tone="neutral"
      size="md"
      pressed={locked}
      className="drone-lock drone-step"
      onClick={() => send({ type: 'drone/patch', patch: { locks: { ...drone.locks, [lock]: !locked } } })}
    />
  )
}
