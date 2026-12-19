import { Button, Group, Modal, Text } from '@mantine/core'
import type { ReactNode } from 'react'
import { useOverlay } from '../hooks/useOverlay'

interface Props {
  opened: boolean
  title: string
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
  zIndex?: number
  children: ReactNode
}

// A question with a way out and one destructive answer. Both close it, the answer also runs.
export function ConfirmModal({ opened, title, confirmLabel, onConfirm, onClose, zIndex, children }: Props) {
  useOverlay(opened)
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered size="sm" zIndex={zIndex}>
      <Text fz="sm" mb="sm">
        {children}
      </Text>
      <Group gap="xs" justify="flex-end">
        <Button size="xs" variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="xs"
          color="red"
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  )
}
