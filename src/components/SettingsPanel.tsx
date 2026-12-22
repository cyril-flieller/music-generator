import {
  Anchor,
  Center,
  Collapse,
  Button,
  Divider,
  Group,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Tooltip,
  useMantineColorScheme,
} from '@mantine/core'
import { IconArrowsShuffle, IconGuitarPick, IconPiano } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { COMPACT_VIEWS, type CompactView } from '../audio/transport'
import { THEMES, type Theme } from '../display/prefs'
import { NOTE_COLORS, REFERENCE_LABEL } from '../display/tones'
import type { Library } from '../hooks/useLibrary'
import { usePrefs } from '../hooks/usePrefs'
import { KEY_ROOTS, displayKey } from '../theory/notes'
import { FAMILIES, getMode, modeId } from '../theory/scales'
import { METER_IDS, type Meter } from '../theory/time'
import type { View } from './sceneContext'
import { usePanelSlot, type Panel } from './panelSlot'
import { OptionSelect } from './OptionSelect'
import { CreditsModal } from './Credits'
import { SongLibrary } from './SongLibrary'
import { clsx } from '../util/clsx'

interface DisplayProps {
  view: View
  onView: (view: View) => void
  showTabs: boolean
  onShowTabs: (show: boolean) => void
  showRhythm: boolean
  onShowRhythm: (show: boolean) => void
}

interface TonalityProps {
  meter: Meter
  onMeter: (meter: Meter) => void
  root: string
  onRoot: (root: string) => void
  mode: string
  onMode: (mode: string) => void
  onNewKey: () => void
}

interface LibraryProps {
  library: Library
  activeName: string
  onExportSong: () => void
}

interface Props {
  page: 'scene' | 'song'
  tonality: TonalityProps
  display: DisplayProps
  songs: LibraryProps
  panel: Panel | null
  compact: boolean
}

const THEME_LABEL: Record<Theme, string> = { auto: 'System', light: 'Light', dark: 'Dark' }

const viewOption = (value: View, label: string, icon: ReactNode) => ({
  value,
  label: (
    <Center style={{ gap: 6 }}>
      {icon}
      <span>{label}</span>
    </Center>
  ),
})

function Settings({
  page,
  tonality,
  display,
  songs,
}: {
  page: 'scene' | 'song'
  tonality: TonalityProps
  display: DisplayProps
  songs: LibraryProps
}) {
  const { family } = getMode(tonality.mode)
  const { noteColors, rollView, set } = usePrefs()
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  const [credits, setCredits] = useState(false)
  return (
    <Stack gap="md">
      {page === 'scene' && (
        <>
          <Group gap="md" align="flex-end" wrap="wrap">
            <OptionSelect
              label="Key"
              w={90}
              data={KEY_ROOTS.map((k) => ({ value: k, label: displayKey(k) }))}
              value={tonality.root}
              onChange={tonality.onRoot}
            />
            <OptionSelect
              label="Scale"
              w={170}
              data={FAMILIES.map((f) => ({ value: f.id, label: f.name }))}
              value={family.id}
              onChange={(v) => tonality.onMode(modeId(v, 0))}
            />
            <OptionSelect
              label="Mode"
              w={210}
              data={family.modes.map((name, i) => ({ value: modeId(family.id, i), label: name }))}
              value={tonality.mode}
              onChange={tonality.onMode}
            />
            <OptionSelect
              label="Time"
              w={90}
              data={METER_IDS.map((m) => ({ value: m, label: m }))}
              value={tonality.meter}
              onChange={(v) => tonality.onMeter(v as Meter)}
            />
            <Tooltip label="Pick a random key. Nothing else changes" openDelay={300}>
              <Button variant="light" leftSection={<IconArrowsShuffle size={18} />} onClick={tonality.onNewKey}>
                New key
              </Button>
            </Tooltip>
          </Group>
          <Group gap="md" align="center" wrap="wrap">
            <SegmentedControl
              radius="md"
              value={display.view}
              onChange={(v) => display.onView(v as View)}
              data={[
                viewOption('piano', 'Piano', <IconPiano size={16} />),
                viewOption('guitar', 'Guitar', <IconGuitarPick size={16} />),
                viewOption('both', 'Both', null),
              ]}
            />
            <Switch
              label="Tabs"
              checked={display.showTabs}
              onChange={(e) => display.onShowTabs(e.currentTarget.checked)}
            />
            <Switch
              label="Rhythm"
              disabled={!display.showTabs}
              checked={display.showRhythm}
              onChange={(e) => display.onShowRhythm(e.currentTarget.checked)}
            />
          </Group>
          <Divider />
        </>
      )}
      <Stack gap={6}>
        <Text fz="xs" fw={600} c="dimmed" tt="uppercase">
          Note colors
        </Text>
        <SegmentedControl
          radius="md"
          w="fit-content"
          aria-label="Note colors"
          value={noteColors}
          onChange={(v) => set({ noteColors: v as (typeof NOTE_COLORS)[number] })}
          data={NOTE_COLORS.map((value) => ({ value, label: value === 'chord' ? 'By chord' : 'By key' }))}
        />
        <Text fz="xs" c="dimmed">
          Notes are colored {REFERENCE_LABEL[noteColors]}. Saved on this device, not in the song.
        </Text>
      </Stack>
      <Stack gap={6}>
        <Text fz="xs" fw={600} c="dimmed" tt="uppercase">
          Piano roll compact view
        </Text>
        <SegmentedControl
          radius="md"
          w="fit-content"
          aria-label="Piano roll compact view"
          value={rollView}
          onChange={(v) => set({ rollView: v as CompactView })}
          data={COMPACT_VIEWS.map((value) => ({ value, label: value === 'roll' ? 'Roll' : 'Notes' }))}
        />
        <Text fz="xs" c="dimmed">
          How piano roll tracks show their notes while collapsed, unless a track sets its own. Saved on this device, not
          in the song.
        </Text>
      </Stack>
      <Stack gap={6}>
        <Text fz="xs" fw={600} c="dimmed" tt="uppercase">
          Theme
        </Text>
        <SegmentedControl
          radius="md"
          w="fit-content"
          aria-label="Theme"
          value={colorScheme}
          onChange={(v) => setColorScheme(v as Theme)}
          data={THEMES.map((value) => ({ value, label: THEME_LABEL[value] }))}
        />
        <Text fz="xs" c="dimmed">
          System follows the device. Saved on this device, not in the song.
        </Text>
      </Stack>
      <Divider />
      <SongLibrary {...songs} />
      <Group justify="flex-end" gap="sm">
        <Anchor component="button" type="button" fz={11} c="dimmed" onClick={() => setCredits(true)}>
          Credits
        </Anchor>
        <Text fz={10} c="dimmed">
          v{__APP_VERSION__}
        </Text>
      </Group>
      <CreditsModal opened={credits} onClose={() => setCredits(false)} />
    </Stack>
  )
}

export function SettingsPanel({ page, tonality, display, songs, panel, compact }: Props) {
  const slot = usePanelSlot()
  if (!slot) return null

  return createPortal(
    <Collapse expanded={panel === 'settings'}>
      <div className={clsx('settings-panel', compact && 'compact')}>
        <Settings page={page} tonality={tonality} display={display} songs={songs} />
      </div>
    </Collapse>,
    slot,
  )
}
