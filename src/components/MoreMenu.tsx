import { Button, Divider, Popover, Stack } from '@mantine/core'
import { IconAdjustmentsAlt, IconSettings, IconTrash } from '@tabler/icons-react'
import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useOverlayState } from '../hooks/useOverlay'
import { ModuleChannelContext, OpenInMixerContext } from './mixer/MixerContext'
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
  const channel = useContext(ModuleChannelContext)
  const openInMixer = useContext(OpenInMixerContext)
  const [open, setOpen] = useOverlayState()
  const toggle = () => setOpen((o) => !o)
  const menu = (
    <Popover opened={open} onChange={setOpen} width={width} position="bottom-end" shadow="md" withArrow trapFocus>
      <Popover.Target>
        <span className="more-target">
          <ResponsiveButton label="More" icon={IconSettings} compact active={open} expanded={open} onClick={toggle} />
        </span>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          {children}
          {channel && (
            <>
              <Divider />
              <Button
                size="xs"
                variant="subtle"
                justify="flex-start"
                leftSection={<IconAdjustmentsAlt size={14} />}
                onClick={() => {
                  setOpen(false)
                  openInMixer(channel.bus)
                }}
              >
                Open in mixer
              </Button>
            </>
          )}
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
