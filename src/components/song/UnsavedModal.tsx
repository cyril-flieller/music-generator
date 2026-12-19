import { Button, Group, Modal, Text, TextInput } from '@mantine/core'
import { useState } from 'react'
import { useOverlay } from '../../hooks/useOverlay'

interface Props {
  opened: boolean
  // Null when the scene is not a part yet: saving then needs a name.
  partName: string | null
  defaultName: string
  discardLabel: string
  onSave: (name: string) => void
  onDiscard: () => void
  onCancel: () => void
}

export function UnsavedModal({ opened, partName, defaultName, discardLabel, onSave, onDiscard, onCancel }: Props) {
  const [name, setName] = useState(defaultName)
  useOverlay(opened)
  return (
    <Modal opened={opened} onClose={onCancel} title="Unsaved changes" centered size="sm">
      <Text fz="sm" mb="sm">
        {partName === null ? 'This scene is not in the song yet.' : `Your changes to ${partName} are not saved yet.`}
      </Text>
      {partName === null && (
        <TextInput
          label="Part name"
          size="xs"
          mb="sm"
          data-autofocus
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
        />
      )}
      <Group gap="xs" justify="flex-end">
        <Button size="xs" variant="default" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="xs" variant="light" color="red" onClick={onDiscard}>
          {discardLabel}
        </Button>
        <Button size="xs" disabled={partName === null && name.trim() === ''} onClick={() => onSave(name.trim())}>
          {partName === null ? 'Save as part' : 'Update part'}
        </Button>
      </Group>
    </Modal>
  )
}
