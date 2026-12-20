import { Button, Divider, Popover, Stack } from '@mantine/core'
import { IconSettings, IconTrash } from '@tabler/icons-react'
import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useOverlayState } from '../hooks/useOverlay'
import { RemoveContext } from './moduleLayout'
import { SectionSlot } from './sectionSlot'
import { ResponsiveButton } from './ResponsiveButton'

interface Props {
  children: ReactNode
  width?: number
}

// Secondary options of a module. Inside a Section it always lands at the far right of the header row.
export function MoreMenu({ children, width = 300 }: Props) {
  const slot = useContext(SectionSlot)
  const removal = useContext(RemoveContext)
  const [open, setOpen] = useOverlayState()
  const toggle = () => setOpen((o) => !o)
  const menu = (
    <Popover
      opened={open}
      onChange={setOpen}
      width={width}
      position="bottom-end"
      shadow="md"
      withArrow
      trapFocus
      withRoles={false}
    >
      <Popover.Target>
        <span className="more-target">
          <ResponsiveButton label="More" icon={IconSettings} compact active={open} expanded={open} onClick={toggle} />
        </span>
      </Popover.Target>
      <Popover.Dropdown role="dialog" aria-label="More">
        <Stack gap="sm">
          {children}
          {removal && (
            <>
              <Divider />
              <Button
                size="xs"
                variant="subtle"
                color="red"
                justify="flex-start"
                leftSection={<IconTrash size={14} />}
                onClick={() => {
                  setOpen(false)
                  removal.run()
                }}
              >
                {removal.label}
              </Button>
            </>
          )}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  )
  if (slot === undefined) return menu
  return slot ? createPortal(menu, slot) : null
}
