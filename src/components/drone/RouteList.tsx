import { Button, Menu } from '@mantine/core'
import { IconPlus, IconX } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import { useOverlayState } from '../../hooks/useOverlay'
import { DRONE_DESTS, type DroneDest } from '../../theory/droneTypes'
import { ToolButton } from '../ToolButton'
import { toneLook } from '../toolTones'
import { useDrone } from './context'
import { DEST_NAMES, MOD_NAMES, activeDests, withRoute, type ModIndex } from './motion'
import { activeAmountScale, formatAmount } from './scales'
import { ValueSlider } from './ValueSlider'

// A route starts here: a quarter of the way, so it is heard and still has room both ways.
const FIRST_AMOUNT = 30

// The routes of one modulator that carry something now, each with its amount and a way to take it away, and a menu to add
// another. The matrix of all routes is the same data in a table.
export function RouteList({ index }: { index: ModIndex }) {
  const { drone, send } = useDrone()
  const root = useRef<HTMLDivElement>(null)
  const want = useRef<DroneDest | 'add' | null>(null)
  const [open, setOpen] = useOverlayState()
  const name = MOD_NAMES[index]
  const dests = activeDests(drone.routes, index)
  const free = DRONE_DESTS.filter((d) => !(drone.routes[index][d] ?? 0))

  // After a route comes or goes, the focus goes where the hand was: the new slider, the next one, or the menu.
  useEffect(() => {
    const target = want.current
    if (target === null) return
    want.current = null
    const el =
      target === 'add'
        ? root.current?.querySelector<HTMLElement>('.drone-add-route')
        : root.current?.querySelector<HTMLElement>(`[data-dest="${target}"] [role="slider"]`)
    el?.focus()
  }, [drone.routes])

  const set = (dest: DroneDest, amount: number) =>
    send({ type: 'drone/patch', patch: { routes: withRoute(drone.routes, index, dest, amount) } })
  const remove = (dest: DroneDest) => {
    const at = dests.indexOf(dest)
    want.current = dests[at + 1] ?? dests[at - 1] ?? 'add'
    set(dest, 0)
  }
  const add = (dest: DroneDest) => {
    want.current = dest
    set(dest, FIRST_AMOUNT)
  }

  return (
    <div ref={root} className="drone-routes">
      {dests.length === 0 ? (
        <p className="drone-routes-empty">No route yet.</p>
      ) : (
        <ul className="drone-route-list" aria-label={`${name} routes`}>
          {dests.map((dest) => (
            <li key={dest} className="drone-route" data-dest={dest}>
              <ValueSlider
                label={DEST_NAMES[dest]}
                name={`${name} to ${DEST_NAMES[dest]}`}
                scale={activeAmountScale}
                fill="center"
                value={drone.routes[index][dest] ?? 0}
                format={formatAmount}
                toPatch={(amount) => ({ ...drone, routes: withRoute(drone.routes, index, dest, amount) })}
                onCommit={(amount) => (amount === 0 ? remove(dest) : set(dest, amount))}
                onReset={() => remove(dest)}
              />
              <ToolButton
                label={`Remove ${name} to ${DEST_NAMES[dest]}`}
                icon={IconX}
                tone="neutral"
                className="drone-step drone-route-remove"
                onClick={() => remove(dest)}
              />
            </li>
          ))}
        </ul>
      )}
      <Menu position="bottom-start" shadow="md" opened={open} onChange={setOpen} disabled={free.length === 0}>
        <Menu.Target>
          <Button
            size="xs"
            {...toneLook('action', false)}
            leftSection={<IconPlus size={14} />}
            className="drone-add-route"
            aria-label={`Add route to ${name}`}
            disabled={free.length === 0}
          >
            Add route
          </Button>
        </Menu.Target>
        <Menu.Dropdown aria-label={`Destinations for ${name}`}>
          {free.map((dest) => (
            <Menu.Item key={dest} className="drone-menu-item" onClick={() => add(dest)}>
              {DEST_NAMES[dest]}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    </div>
  )
}
