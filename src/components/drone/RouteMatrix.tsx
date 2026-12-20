import { useState } from 'react'
import { DRONE_DESTS } from '../../theory/droneTypes'
import { useDrone } from './context'
import { ModBadge } from './ModBadge'
import { DEST_NAMES, MOD_INDEXES, MOD_NAMES, withRoute } from './motion'
import { amountScale, formatAmount } from './scales'
import { ValueSlider } from './ValueSlider'

// Every modulator against every destination, for a wide screen. A cell at zero is no route.
export function RouteMatrix() {
  const { drone, send } = useDrone()
  const [open, setOpen] = useState(false)
  return (
    <details className="drone-matrix" open={open}>
      <summary
        onClick={(e) => {
          e.preventDefault()
          setOpen((o) => !o)
        }}
      >
        All routes
      </summary>
      {open && (
        <div className="drone-matrix-scroll" role="group" aria-label="All routes">
          <div className="drone-matrix-grid">
            <span />
            {DRONE_DESTS.map((dest) => (
              <span key={dest} className="drone-matrix-dest">
                {DEST_NAMES[dest]}
              </span>
            ))}
            {MOD_INDEXES.map((m) => (
              <div key={m} className="drone-matrix-row">
                <span className="drone-matrix-mod">
                  <ModBadge index={m} />
                  {MOD_NAMES[m]}
                </span>
                {DRONE_DESTS.map((dest) => (
                  <ValueSlider
                    key={dest}
                    compact
                    label={DEST_NAMES[dest]}
                    name={`${MOD_NAMES[m]} to ${DEST_NAMES[dest]} (all routes)`}
                    scale={amountScale}
                    fill="center"
                    mod={m}
                    value={drone.routes[m][dest] ?? 0}
                    format={formatAmount}
                    className="drone-matrix-cell"
                    toPatch={(amount) => ({ ...drone, routes: withRoute(drone.routes, m, dest, amount) })}
                    onCommit={(amount) =>
                      send({ type: 'drone/patch', patch: { routes: withRoute(drone.routes, m, dest, amount) } })
                    }
                    onReset={() =>
                      send({ type: 'drone/patch', patch: { routes: withRoute(drone.routes, m, dest, 0) } })
                    }
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </details>
  )
}
