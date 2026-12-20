import { Button, Group, Popover, Stack, TextInput } from '@mantine/core'
import { useState, type ReactNode } from 'react'
import { useOverlayState } from '../../hooks/useOverlay'
import { MAX_NAME } from '../../song/types'

interface Props {
  label: string
  action: string
  defaultName: string
  onSave: (name: string) => void
  children: (props: { open: boolean; toggle: () => void }) => ReactNode
}

// Asks for a name before a save. Enter saves, Escape closes.
export function NamePopover({ label, action, defaultName, onSave, children }: Props) {
  const [open, setOpen] = useOverlayState()
  const [name, setName] = useState(defaultName)
  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    setOpen(false)
    onSave(trimmed)
  }
  const toggle = () => {
    if (!open) setName(defaultName)
    setOpen((o) => !o)
  }
  return (
    <Popover
      opened={open}
      onChange={setOpen}
      position="bottom-start"
      shadow="md"
      withArrow
      trapFocus
      withRoles={false}
      width={280}
    >
      <Popover.Target>
        <span className="name-popover-target">{children({ open, toggle })}</span>
      </Popover.Target>
      <Popover.Dropdown role="dialog" aria-label={label}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Stack gap="xs">
            <TextInput
              label={label}
              size="xs"
              data-autofocus
              maxLength={MAX_NAME}
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Group gap="xs" justify="flex-end">
              <Button size="xs" variant="default" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="xs" type="submit" disabled={name.trim() === ''}>
                {action}
              </Button>
            </Group>
          </Stack>
        </form>
      </Popover.Dropdown>
    </Popover>
  )
}
