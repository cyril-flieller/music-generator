import { Alert, Badge, Button, Group, Menu, Stack, Text } from '@mantine/core'
import {
  IconCopy,
  IconDots,
  IconDownload,
  IconFilePlus,
  IconPlaylist,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react'
import { useRef, useState } from 'react'
import { DEMOS } from '../demos'
import type { Library } from '../hooks/useLibrary'
import type { LibrarySummary } from '../song/entry'
import { MAX_NAME } from '../song/types'
import { formatBytes } from '../util/formatBytes'
import { ConfirmModal } from './ConfirmModal'
import { InlineName } from './InlineName'
import { ToolButton } from './ToolButton'

interface Props {
  library: Library
  // The open song's name as the editor has it, which runs ahead of the saved list.
  activeName: string
  onExportSong: () => void
}

const when = (time: number) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Row({
  entry,
  name,
  active,
  library,
}: {
  entry: LibrarySummary
  name: string
  active: boolean
  library: Library
}) {
  const [removing, setRemoving] = useState(false)
  return (
    <li className="library-row" data-active={active || undefined}>
      <div className="library-name">
        <InlineName
          value={name}
          label="Song name"
          maxLength={MAX_NAME}
          renameLabel={`Rename ${name}`}
          onCommit={(next) => next !== name && void library.rename(entry.id, next)}
        />
        <Text fz="xs" c="dimmed">
          <time dateTime={new Date(entry.updatedAt).toISOString()}>{when(entry.updatedAt)}</time>
        </Text>
      </div>
      {active ? (
        <Badge variant="light" size="lg" radius="sm">
          Open
        </Badge>
      ) : (
        <Button
          size="compact-sm"
          variant="default"
          disabled={library.busy}
          aria-label={`Open ${name}`}
          onClick={() => void library.open(entry.id)}
        >
          Open
        </Button>
      )}
      <Menu position="bottom-end" shadow="md">
        <Menu.Target>
          <ToolButton label={`Actions for ${name}`} icon={IconDots} tone="layout" disabled={library.busy} />
        </Menu.Target>
        <Menu.Dropdown aria-label={`Actions for ${name}`}>
          <Menu.Item leftSection={<IconCopy size={14} />} onClick={() => void library.duplicate(entry.id)}>
            Duplicate
          </Menu.Item>
          <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => setRemoving(true)}>
            Delete
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <ConfirmModal
        opened={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => void library.remove(entry.id)}
        title="Delete the song?"
        confirmLabel="Delete song"
      >
        {name} is removed from this browser for good. Export it first to keep a copy.
      </ConfirmModal>
    </li>
  )
}

// The songs kept in this browser, with what to do to them. Opening a demo adds a copy here, it never replaces a song.
export function SongLibrary({ library, activeName, onExportSong }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { entries, activeId, busy, message, persistent, usage } = library
  return (
    <Stack gap="xs">
      <Text fz="xs" fw={600} c="dimmed" tt="uppercase">
        Songs
      </Text>
      <Text fz="xs" c="dimmed">
        {persistent
          ? `Stored in this browser, on this device only${usage ? ` (${formatBytes(usage.used)} used of ${formatBytes(usage.quota)})` : ''}. Export to keep a copy elsewhere.`
          : 'This browser refuses to store songs, so they stay in memory and are lost when the tab closes. Export them to keep them.'}
      </Text>
      {message && (
        <Alert
          variant="light"
          color={message.kind === 'error' ? 'red' : 'blue'}
          withCloseButton
          closeButtonLabel="Dismiss"
          onClose={library.dismissMessage}
          role={message.kind === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </Alert>
      )}
      <ul className="library-list" aria-label="Songs in this browser" aria-busy={busy}>
        {entries.map((entry) => (
          <Row
            key={entry.id}
            entry={entry}
            name={entry.id === activeId ? activeName : entry.name}
            active={entry.id === activeId}
            library={library}
          />
        ))}
      </ul>
      <Group gap="sm" align="center" wrap="wrap">
        <Button
          variant="default"
          leftSection={<IconFilePlus size={18} />}
          disabled={busy}
          onClick={() => void library.create()}
        >
          New song
        </Button>
        <Menu position="bottom-start" shadow="md">
          <Menu.Target>
            <Button variant="default" leftSection={<IconPlaylist size={18} />} disabled={busy}>
              Load demo
            </Button>
          </Menu.Target>
          <Menu.Dropdown aria-label="Demo songs">
            {DEMOS.map((demo) => (
              <Menu.Item key={demo.id} onClick={() => void library.openDemo(demo)}>
                {demo.name}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
        <Button
          variant="default"
          leftSection={<IconUpload size={18} />}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          Import
        </Button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Song file"
          onChange={(e) => {
            const picked = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (picked) void library.importFile(picked)
          }}
        />
        <Button variant="default" leftSection={<IconDownload size={18} />} onClick={onExportSong}>
          Export song
        </Button>
        <Button
          variant="default"
          leftSection={<IconDownload size={18} />}
          disabled={busy}
          onClick={() => void library.exportAll()}
        >
          Export all
        </Button>
      </Group>
    </Stack>
  )
}
