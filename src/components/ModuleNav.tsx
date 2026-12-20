import { Button, Group, Menu } from '@mantine/core'
import { IconMinimize, IconPlus } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import { useOverlayState } from '../hooks/useOverlay'
import { ToolButton } from './ToolButton'
import { MODULE_NAMES } from '../song/names'
import { ModuleGlyph } from './moduleIcons'
import { kindOfModule } from './moduleKinds'
import type { BaseModuleKey, ModuleKey } from './moduleLayout'

const ADDABLE = ['bass', 'drums', 'melody', 'drone'] as const satisfies BaseModuleKey[]

interface AddProps {
  present: string[]
  onAdd: (module: (typeof ADDABLE)[number]) => void
  onAddTrack: () => void
}

// Lists the modules that are not in the scene yet, and always offers a new melody track.
export function AddModule({ present, onAdd, onAddTrack }: AddProps) {
  const absent = ADDABLE.filter((m) => !present.includes(m))
  const [open, setOpen] = useOverlayState()
  return (
    <Menu position="bottom-start" shadow="md" opened={open} onChange={setOpen}>
      <Menu.Target>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} className="module-add">
          Module
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        {absent.map((m) => (
          <Menu.Item key={m} leftSection={<ModuleGlyph kind={m} size={14} />} onClick={() => onAdd(m)}>
            Add {MODULE_NAMES[m]}
          </Menu.Item>
        ))}
        <Menu.Item leftSection={<ModuleGlyph kind="track" size={14} />} onClick={onAddTrack}>
          Add Track
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}

interface SwitcherProps {
  keys: ModuleKey[]
  titles: Record<string, string>
  focus: ModuleKey
  onFocus: (key: ModuleKey | null) => void
}

// Phone layout: the full screen module owns the page, so the way out and the other modules are pinned here.
export function ModuleSwitcher({ keys, titles, focus, onFocus }: SwitcherProps) {
  const ref = useRef<HTMLElement>(null)
  // Stays pinned right under the sticky transport bar, whatever its current height.
  useEffect(() => {
    const bar = document.querySelector('.toolbar')
    if (!bar || !ref.current) return
    const nav = ref.current
    const place = () => nav.style.setProperty('top', `${Math.round(bar.getBoundingClientRect().bottom) + 6}px`)
    place()
    const ro = new ResizeObserver(place)
    ro.observe(bar)
    return () => ro.disconnect()
  }, [])
  return (
    <nav ref={ref} className="module-switcher" aria-label="Modules">
      <ToolButton
        label="Exit full screen"
        icon={IconMinimize}
        tone="layout"
        active
        className="module-switcher-back"
        onClick={() => onFocus(null)}
      />
      <Group gap={6} wrap="nowrap" className="module-switcher-list">
        {keys.map((k) => (
          <Button
            key={k}
            size="xs"
            leftSection={<ModuleGlyph kind={kindOfModule(k)} size={14} />}
            variant={k === focus ? 'filled' : 'default'}
            aria-current={k === focus ? 'true' : undefined}
            onClick={() => onFocus(k)}
          >
            {titles[k]}
          </Button>
        ))}
      </Group>
    </nav>
  )
}
