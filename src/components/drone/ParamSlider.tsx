import { DRONE_CATALOG, offsetFor, paramAt } from '../../theory/drone/patch'
import type { DroneParam } from '../../theory/droneTypes'
import { useDrone } from './context'
import { unitScale } from './scales'
import { ValueSlider } from './ValueSlider'

interface Props {
  param: DroneParam
  // The layer it belongs to, which makes its accessible name unique: "Swarm level".
  group: string
}

// A sound parameter at the home position of the pad. Moving it stores an offset on top of the corner mix.
export function ParamSlider({ param, group }: Props) {
  const { drone, send } = useDrone()
  const spec = DRONE_CATALOG[param]
  return (
    <ValueSlider
      label={spec.label}
      name={`${group} ${spec.label.toLowerCase()}`}
      scale={unitScale}
      value={paramAt(drone, param, drone.puck)}
      format={spec.format}
      toPatch={(value) => ({ ...drone, offsets: { ...drone.offsets, [param]: offsetFor(drone, param, value) } })}
      onCommit={(value) => send({ type: 'drone/offset', param, offset: offsetFor(drone, param, value) })}
      onReset={() => send({ type: 'drone/offset', param, offset: 0 })}
    />
  )
}
