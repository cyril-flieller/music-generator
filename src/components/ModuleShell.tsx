import { Group, Paper, Title } from '@mantine/core'
import { IconChevronDown, IconChevronRight, IconMaximize, IconMinimize, IconTrash } from '@tabler/icons-react'
import { useContext, useState, type ReactNode } from 'react'
import type { Bus } from '../audio'
import { ChannelMute } from './ChannelMute'
import { MODULE_NAMES } from '../song/names'
import { ModuleGlyph } from './moduleIcons'
import { kindOfModule } from './moduleKinds'
import { ModuleLayoutContext, RemoveContext, type BaseModuleKey, type ModuleKey } from './moduleLayout'
import { SectionSlot } from './sectionSlot'
import { ToolButton } from './ToolButton'

const removable = (id: ModuleKey) => id !== 'chords'

interface Props {
  id: ModuleKey
  // Defaults to the module name. A melody track always gives its own.
  title?: string
  channel?: { bus: Bus; label: string }
  // One readable line for the collapsed strip.
  summary: ReactNode
  aside?: ReactNode
  meta?: ReactNode
  // Right after the title, in every state: the module's own play button.
  afterMute?: ReactNode
  // Replaces the remove button at the far right of the collapsed strip, for a module that cannot be removed.
  collapsedAction?: ReactNode
  children: ReactNode
}

// Collapsed modules keep the remove button at the far right. Open ones move it to the end of their More menu.
function RemoveModule({ id, title }: { id: ModuleKey; title: string }) {
  const { remove } = useContext(ModuleLayoutContext)
  return <ToolButton label={`Remove ${title}`} icon={IconTrash} tone="danger" onClick={() => remove(id)} />
}

interface LeadProps {
  id: ModuleKey
  title: string
  channel: Props['channel']
  open: boolean
  full: boolean
  meta?: ReactNode
  afterMute?: ReactNode
}

// Chevron and full screen icons, then the title, then the mute and the remove button.
function Lead({ id, title, channel, open, full, meta, afterMute }: LeadProps) {
  const { setFocus, toggle } = useContext(ModuleLayoutContext)
  return (
    <Group gap="xs" align="center" wrap="nowrap" mih={30} className="module-lead">
      {!full && (
        <ToolButton
          label={open ? `Collapse ${title}` : `Expand ${title}`}
          icon={open ? IconChevronDown : IconChevronRight}
          tone="layout"
          expanded={open}
          onClick={() => toggle(id)}
        />
      )}
      <ToolButton
        label={full ? 'Exit full screen' : `Full screen ${title}`}
        icon={full ? IconMinimize : IconMaximize}
        tone="layout"
        active={full}
        onClick={() => setFocus(full ? null : id)}
      />
      <ModuleGlyph kind={kindOfModule(id)} size={18} className="module-glyph" />
      <Title order={3} title={open ? undefined : title}>
        {title}
      </Title>
      {channel && <ChannelMute bus={channel.bus} label={channel.label} />}
      {afterMute}
      {meta}
    </Group>
  )
}

// A module is a one line strip, opened in place, or full screen with every other module hidden.
export function ModuleShell({
  id,
  title: given,
  channel,
  summary,
  aside,
  meta,
  afterMute,
  collapsedAction,
  children,
}: Props) {
  const { focus, expanded, toggle, remove } = useContext(ModuleLayoutContext)
  const title = given ?? MODULE_NAMES[id as BaseModuleKey]
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const full = focus === id
  const open = full || expanded.has(id)

  if (focus !== null && !full) return null

  if (!open)
    return (
      <Paper
        withBorder
        radius="lg"
        shadow="xs"
        className="section module-compact"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest('button, input, a, [role="button"]')) toggle(id)
        }}
      >
        <div className="module-compact-head">
          <Lead id={id} title={title} channel={channel} open={false} full={false} meta={meta} afterMute={afterMute} />
        </div>
        <div className="module-summary">{summary}</div>
        <div className="module-compact-remove">
          {removable(id) ? <RemoveModule id={id} title={title} /> : collapsedAction}
        </div>
      </Paper>
    )

  return (
    <Paper withBorder radius="lg" shadow="xs" className="section">
      <RemoveContext.Provider value={removable(id) ? { label: `Remove ${title}`, run: () => remove(id) } : null}>
        <SectionSlot.Provider value={slot}>
          <div className="section-head">
            <div className="section-lead">
              <Lead id={id} title={title} channel={channel} open full={full} meta={meta} afterMute={afterMute} />
            </div>
            <div className="section-right">
              {aside && <div className="section-aside">{aside}</div>}
              <div className="section-more" ref={setSlot} />
            </div>
          </div>
        </SectionSlot.Provider>
      </RemoveContext.Provider>
      <div className="section-body">{children}</div>
    </Paper>
  )
}
