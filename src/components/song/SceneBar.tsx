import { Button, Group, Paper, Text, VisuallyHidden } from '@mantine/core'
import { IconDeviceFloppy, IconCopyPlus, IconArrowBackUp, IconRefresh } from '@tabler/icons-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NamePopover } from './NamePopover'

interface Props {
  // Null when the scene is not linked to a part yet.
  partName: string | null
  dirty: boolean
  partCount: number
  onSaveAsPart: (name: string) => void
  onSaveAsNew: (name: string) => void
  onUpdate: () => void
  onRevert: () => void
  // Sits at the far right of the bar.
  extra?: ReactNode
}

// Says what the scene on screen is: a part being edited, or a scene that is not in the song yet.
export function SceneBar({ partName, dirty, partCount, onSaveAsPart, onSaveAsNew, onUpdate, onRevert, extra }: Props) {
  const [saved, setSaved] = useState('')
  const next = `Part ${partCount + 1}`
  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(''), 4000)
    return () => window.clearTimeout(timer)
  }, [saved])
  return (
    <Paper withBorder radius="lg" shadow="xs" className="scene-bar">
      <VisuallyHidden role="status">{saved}</VisuallyHidden>
      {partName === null ? (
        <>
          <Text fz="sm" className="scene-bar-title">
            <b>New scene</b>
            <Text span c="dimmed">
              {' '}
              not in the song yet
            </Text>
          </Text>
          <Group gap="xs" wrap="wrap" className="scene-bar-actions">
            <NamePopover
              label="Part name"
              action="Save"
              defaultName={next}
              onSave={(name) => {
                onSaveAsPart(name)
                setSaved(`Saved as ${name}`)
              }}
            >
              {({ open, toggle }) => (
                <Button
                  size="xs"
                  variant="light"
                  color="violet"
                  leftSection={<IconDeviceFloppy size={14} />}
                  aria-expanded={open}
                  onClick={toggle}
                >
                  Save as part
                </Button>
              )}
            </NamePopover>
          </Group>
        </>
      ) : (
        <>
          <Text fz="sm" className="scene-bar-title">
            Editing: <b>{partName}</b>
            {dirty && (
              <span className="dirty-dot" role="img" aria-label="Unsaved changes" title="Unsaved changes">
                ●
              </span>
            )}
          </Text>
          {dirty && (
            <Group gap="xs" wrap="wrap" className="scene-bar-actions">
              <Button
                size="xs"
                variant="filled"
                color="violet"
                leftSection={<IconRefresh size={14} />}
                onClick={() => {
                  onUpdate()
                  setSaved(`Updated ${partName}`)
                }}
              >
                Update part
              </Button>
              <NamePopover
                label="New part name"
                action="Save"
                defaultName={`${partName} copy`}
                onSave={(name) => {
                  onSaveAsNew(name)
                  setSaved(`Saved as ${name}`)
                }}
              >
                {({ open, toggle }) => (
                  <Button
                    size="xs"
                    variant="light"
                    color="violet"
                    leftSection={<IconCopyPlus size={14} />}
                    aria-expanded={open}
                    onClick={toggle}
                  >
                    Save as new part
                  </Button>
                )}
              </NamePopover>
              <Button size="xs" variant="default" leftSection={<IconArrowBackUp size={14} />} onClick={onRevert}>
                Revert
              </Button>
            </Group>
          )}
        </>
      )}
      {extra && <div className="scene-bar-extra">{extra}</div>}
    </Paper>
  )
}
