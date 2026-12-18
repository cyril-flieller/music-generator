import {
  ActionIcon,
  Button,
  Center,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Slider,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core'
import {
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
import type { ReactNode } from 'react'
import { CHORD_SOUNDS } from '../audio'
import { CHORD_RHYTHMS } from '../theory/comping'
import { KEY_ROOTS, displayKey } from '../theory/notes'
import { FEELS, feelOf, type Preset } from '../theory/presets'
import { FAMILIES, modeId } from '../theory/scales'
import type { View } from './ChordCard'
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
  const family = p.mode.split('-')[0]
  return (
    <Paper withBorder radius="lg" p="md" shadow="sm" className="toolbar">
      <Stack gap="md">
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
            value={family}
            onChange={(v) => v && p.onMode(modeId(v, 0))}
          />
          <Select
            label="Mode"
            w={210}
            allowDeselect={false}
            data={FAMILIES.find((f) => f.id === family)!.modes.map((name, i) => ({
              value: modeId(family, i),
              label: name,
            }))}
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
        </Group>
        <Group gap="sm" align="center" wrap="wrap">
          <Button
            variant="gradient"
            gradient={{ from: 'violet', to: 'indigo', deg: 120 }}
            leftSection={p.isRandom ? <IconDice5 size={18} /> : <IconSparkles size={18} />}
            onClick={p.onRegenerate}
          >
            {p.isRandom ? 'New random chords' : 'Another preset'}
          </Button>
          <Button variant="light" color="violet" leftSection={<IconWand size={18} />} onClick={p.onVary}>
            Vary unlocked
          </Button>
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
            data={Object.entries(CHORD_SOUNDS).map(([value, i]) => ({ value, label: i.name }))}
            value={p.chordSound}
            onChange={(v) => v && p.onChordSound(v)}
          />
          <Select
            w={170}
            size="sm"
            allowDeselect={false}
            leftSection={<IconMetronome size={16} />}
            aria-label="Chord rhythm"
            maxDropdownHeight={360}
            data={[...new Set(Object.values(CHORD_RHYTHMS).map((r) => r.genre))].map((group) => ({
              group,
              items: Object.entries(CHORD_RHYTHMS)
                .filter(([, r]) => r.genre === group)
                .map(([value, r]) => ({ value, label: r.name })),
            }))}
            value={p.chordRhythm}
            onChange={(v) => v && p.onChordRhythm(v)}
          />
        </Group>
      </Stack>
    </Paper>
  )
}
