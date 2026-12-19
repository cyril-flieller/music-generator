import { Button, Group, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useEffect, useRef } from 'react'
import type { SongEditor } from './useSongEditor'

// A destructive action offers to take itself back until anything else touches the history.
export function useUndoNotice({ notice, undoStep, undo }: Pick<SongEditor, 'notice' | 'undoStep' | 'undo'>) {
  const shown = useRef<{ id: string; step: unknown } | null>(null)
  const seen = useRef(notice?.seq ?? 0)
  useEffect(() => {
    if (shown.current && shown.current.step !== undoStep) {
      notifications.hide(shown.current.id)
      shown.current = null
    }
    if (!notice || notice.seq === seen.current) return
    seen.current = notice.seq
    const id = `undo-${notice.seq}`
    notifications.show({
      id,
      autoClose: 6000,
      withBorder: true,
      message: (
        <Group gap="xs" wrap="nowrap" justify="space-between">
          <Text fz="sm">{notice.text}.</Text>
          <Button size="compact-sm" variant="light" onClick={undo}>
            Undo
          </Button>
        </Group>
      ),
    })
    shown.current = { id, step: undoStep }
  }, [notice, undoStep, undo])
}
