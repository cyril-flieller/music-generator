import { DRONE_CATALOG, offsetFor, paramAt } from '../../theory/drone/patch'
import type { DroneParam } from '../../theory/droneTypes'
import { useDrone } from './context'
import { DEST_OF, dominantMod, heardValue, sweptRange } from './motion'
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
  const value = paramAt(drone, param, drone.puck)
  const dest = DEST_OF[param]
  const swept = sweptRange(drone, param, value)
  return (
    <ValueSlider
      label={spec.label}
      name={`${group} ${spec.label.toLowerCase()}`}
      scale={unitScale}
      value={value}
      format={spec.format}
      range={swept ?? undefined}
      mod={dest ? dominantMod(drone.routes, dest) : null}
      liveOf={swept ? (clock) => heardValue(drone, param, clock) : undefined}
      toPatch={(value) => ({ ...drone, offsets: { ...drone.offsets, [param]: offsetFor(drone, param, value) } })}
      onCommit={(value) => send({ type: 'drone/offset', param, offset: offsetFor(drone, param, value) })}
      onReset={() => send({ type: 'drone/offset', param, offset: 0 })}
    />
  )
}
