import {
  ActionIcon,
  Button,
  Center,
  Collapse,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Switch,
  Select,
  Slider,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import {
  IconAdjustmentsAlt,
  IconAdjustmentsHorizontal,
  IconArrowsRightLeft,
  IconStairsUp,
  IconChevronUp,
  IconDice5,
  IconGuitarPick,
  IconLink,
  IconMetronome,
  IconPiano,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconRepeat,
  IconSparkles,
  IconUnlink,
  IconVolume,
  IconWand,
} from '@tabler/icons-react'
import { useMediaQuery } from '@mantine/hooks'
import { useState, type ReactNode } from 'react'
import { CHORD_SOUNDS } from '../audio'
import { Mixer, type MixerTrack } from './Mixer'
import { CHANGE_PATTERNS, CHORD_RHYTHMS, RHYTHM_PHRASES } from '../theory/comping'
import { KEY_ROOTS, displayKey } from '../theory/notes'
import { FEELS, feelOf, type Preset } from '../theory/presets'
import { FAMILIES, getMode, modeId } from '../theory/scales'
import type { View } from './ChordCard'
import { genreOptions, namedOptions } from './selectData'
import { ProgressionPicker, type PickerGroup } from './ProgressionPicker'

interface Props {
  root: string
  onRoot: (root: string) => void
  mode: string
  onMode: (mode: string) => void
  length: number
  onLength: (length: number) => void
  source: string
  isRandom: boolean
  currentPreset: Preset | undefined
  pickerGroups: PickerGroup[]
  onChoose: (source: string) => void
  linkGroove: boolean
  onToggleLinkGroove: () => void
  view: View
  onView: (view: View) => void
  showTabs: boolean
  onShowTabs: (show: boolean) => void
  showRhythm: boolean
  onShowRhythm: (show: boolean) => void
  onRegenerate: () => void
  onVary: () => void
  playing: number | null
  onPlay: () => void
  onStop: () => void
  loop: boolean
  onToggleLoop: () => void
  bpm: number
  onBpm: (bpm: number) => void
  chordSound: string
  onChordSound: (sound: string) => void
  chordRhythm: string
  onChordRhythm: (rhythm: string) => void
  changes: string
  onChanges: (changes: string) => void
  phrase: string
  tracks: MixerTrack[]
  onPhrase: (phrase: string) => void
}

const viewOption = (value: View, label: string, icon: ReactNode) => ({
  value,
  label: (
    <Center style={{ gap: 6 }}>
      {icon}
      <span>{label}</span>
    </Center>
  ),
})

export function Toolbar(p: Props) {
  const { family } = getMode(p.mode)
  const compact = useMediaQuery('(max-width: 48em)', false, { getInitialValueInEffect: false })
  const [open, setOpen] = useState(!compact)
  const [mixerOpen, setMixerOpen] = useState(false)
  const summary = `${displayKey(p.root)} ${getMode(p.mode).name} · ${p.isRandom ? 'Random' : p.source}`
  return (
    <Paper
      withBorder
      radius="lg"
      p={compact ? 'xs' : 'md'}
      shadow="sm"
      className={`toolbar ${open || mixerOpen ? 'open' : ''}`}
    >
      <Group gap="xs" wrap="nowrap" className="toolbar-bar">
        {p.playing === null ? (
          <Button
            variant="gradient"
            gradient={{ from: 'teal.6', to: 'green.5', deg: 120 }}
            leftSection={<IconPlayerPlayFilled size={16} />}
            onClick={p.onPlay}
            className="play-button"
          >
            Play
          </Button>
        ) : (
          <Button
            variant="filled"
            color="red"
            leftSection={<IconPlayerStopFilled size={16} />}
            onClick={p.onStop}
            className="play-button"
          >
            Stop
          </Button>
        )}
        <Tooltip label={p.loop ? 'Loop on' : 'Loop off'} openDelay={300}>
          <ActionIcon
            size="lg"
            variant={p.loop ? 'filled' : 'default'}
            color="teal"
            aria-label="Loop"
            aria-pressed={p.loop}
            onClick={p.onToggleLoop}
          >
            <IconRepeat size={18} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={p.isRandom ? 'New random chords' : 'Another preset'} openDelay={300}>
          <ActionIcon
            size="lg"
            variant="gradient"
            gradient={{ from: 'violet', to: 'indigo', deg: 120 }}
            aria-label={p.isRandom ? 'New random chords' : 'Another preset'}
            onClick={p.onRegenerate}
          >
            {p.isRandom ? <IconDice5 size={18} /> : <IconSparkles size={18} />}
          </ActionIcon>
        </Tooltip>
        <Text fz="sm" fw={600} truncate className="toolbar-summary">
          {summary}
        </Text>
        <Tooltip label={mixerOpen ? 'Hide mixer' : 'Mixer'} openDelay={300}>
          <ActionIcon
            size="lg"
            variant={mixerOpen ? 'light' : 'default'}
            color="violet"
            aria-label={mixerOpen ? 'Hide mixer' : 'Show mixer'}
            aria-expanded={mixerOpen}
            onClick={() => setMixerOpen((o) => !o)}
          >
            <IconAdjustmentsAlt size={18} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label={open ? 'Hide settings' : 'Show settings'} openDelay={300}>
          <ActionIcon
            size="lg"
            variant={open ? 'light' : 'default'}
            color="violet"
            aria-label={open ? 'Hide settings' : 'Show settings'}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <IconChevronUp size={18} /> : <IconAdjustmentsHorizontal size={18} />}
          </ActionIcon>
        </Tooltip>
      </Group>
      <Collapse expanded={open}>
        <Stack gap="md" pt="md" className="toolbar-settings">
          <Group gap="md" align="flex-end" wrap="wrap">
            <Select
              label="Key"
              w={90}
              allowDeselect={false}
              data={KEY_ROOTS.map((k) => ({ value: k, label: displayKey(k) }))}
              value={p.root}
              onChange={(v) => v && p.onRoot(v)}
            />
            <Select
              label="Scale"
              w={170}
              allowDeselect={false}
              data={FAMILIES.map((f) => ({ value: f.id, label: f.name }))}
              value={family.id}
              onChange={(v) => v && p.onMode(modeId(v, 0))}
            />
            <Select
              label="Mode"
              w={210}
              allowDeselect={false}
              data={family.modes.map((name, i) => ({ value: modeId(family.id, i), label: name }))}
              value={p.mode}
              onChange={(v) => v && p.onMode(v)}
            />
            <NumberInput
              label="Chords"
              w={90}
              min={2}
              max={8}
              clampBehavior="strict"
              allowDecimal={false}
              value={p.length}
              onChange={(v) => {
                const n = Math.min(8, Math.max(2, Number(v) || 2))
                if (n === p.length) return
                p.onLength(n)
              }}
            />
            <Stack gap={4}>
              <Text fz="sm" fw={500}>
                Progression
              </Text>
              <Group gap={6} wrap="nowrap">
                <ProgressionPicker
                  value={p.source}
                  label={p.isRandom ? 'Random' : p.source}
                  groups={p.pickerGroups}
                  onChoose={p.onChoose}
                />
                <Tooltip
                  label={
                    p.linkGroove
                      ? `Presets also set bass and drums${p.currentPreset ? ` (${FEELS[feelOf(p.currentPreset)].name} groove)` : ''}`
                      : 'Presets leave bass and drums alone'
                  }
                  openDelay={300}
                >
                  <ActionIcon
                    size="lg"
                    variant={p.linkGroove ? 'light' : 'default'}
                    color="violet"
                    aria-label="Link bass and drums to the progression preset"
                    aria-pressed={p.linkGroove}
                    onClick={p.onToggleLinkGroove}
                  >
                    {p.linkGroove ? <IconLink size={18} /> : <IconUnlink size={18} />}
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Stack>
            <Group gap="md" align="center" wrap="nowrap">
              <SegmentedControl
                radius="md"
                value={p.view}
                onChange={(v) => p.onView(v as View)}
                data={[
                  viewOption('piano', 'Piano', <IconPiano size={16} />),
                  viewOption('guitar', 'Guitar', <IconGuitarPick size={16} />),
                  viewOption('both', 'Both', null),
                ]}
              />
              <Switch
                color="violet"
                label="Tabs"
                checked={p.showTabs}
                onChange={(e) => p.onShowTabs(e.currentTarget.checked)}
              />
              <Switch
                color="violet"
                label="Rhythm"
                disabled={!p.showTabs}
                checked={p.showRhythm}
                onChange={(e) => p.onShowRhythm(e.currentTarget.checked)}
              />
            </Group>
          </Group>
          <Group gap="sm" align="center" wrap="wrap">
            <Button variant="light" color="violet" leftSection={<IconWand size={18} />} onClick={p.onVary}>
              Vary unlocked
            </Button>
            <Group gap="xs" ml="md" wrap="nowrap">
              <Text fz="sm" c="dimmed">
                BPM
              </Text>
              <Slider w={110} min={50} max={180} value={p.bpm} onChange={p.onBpm} color="violet" />
              <Text fz="sm" w={28}>
                {p.bpm}
              </Text>
            </Group>
            <Select
              w={150}
              size="sm"
              allowDeselect={false}
              leftSection={<IconVolume size={16} />}
              aria-label="Chord sound"
              data={namedOptions(CHORD_SOUNDS)}
              value={p.chordSound}
              onChange={(v) => v && p.onChordSound(v)}
            />
            <Select
              w={170}
              size="sm"
              allowDeselect={false}
              leftSection={<IconMetronome size={16} />}
              aria-label="Chord rhythm"
              data={genreOptions(CHORD_RHYTHMS)}
              value={p.chordRhythm}
              onChange={(v) => v && p.onChordRhythm(v)}
            />
            <Select
              w={215}
              size="sm"
              allowDeselect={false}
              leftSection={<IconArrowsRightLeft size={16} />}
              aria-label="Chord changes"
              data={namedOptions(CHANGE_PATTERNS)}
              value={p.changes}
              onChange={(v) => v && p.onChanges(v)}
            />
            <Select
              w={215}
              size="sm"
              allowDeselect={false}
              leftSection={<IconStairsUp size={16} />}
              aria-label="Rhythm across chords"
              data={namedOptions(RHYTHM_PHRASES)}
              value={p.phrase}
              onChange={(v) => v && p.onPhrase(v)}
            />
          </Group>
        </Stack>
      </Collapse>
      <Collapse expanded={mixerOpen}>
        <Mixer tracks={p.tracks} />
      </Collapse>
    </Paper>
  )
}
