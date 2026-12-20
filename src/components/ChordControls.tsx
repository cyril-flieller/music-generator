import { Group, NumberInput, Text } from '@mantine/core'
import {
  IconArrowsRightLeft,
  IconGuitarPick,
  IconLink,
  IconMetronome,
  IconStairsUp,
  IconUnlink,
  IconVolume,
  IconWand,
} from '@tabler/icons-react'
import { CHORD_SOUNDS } from '../audio'
import { CHANGE_PATTERNS, CHORD_RHYTHMS, RHYTHM_PHRASES } from '../theory/comping'
import { FEELS, feelOf, type Preset } from '../theory/presets'
import { sourceLabel } from '../theory/progression'
import { MAX_SLOTS } from '../song/types'
import { forMeter } from '../theory/time'
import { ProgressionPicker, type PickerGroup } from './ProgressionPicker'
import { MoreMenu } from './MoreMenu'
import { ResponsiveButton } from './ResponsiveButton'
import { genreOptions, namedOptions } from './selectData'
import { ToolButton } from './ToolButton'
import { TUNINGS } from '../voicing/guitar'
import { OptionSelect } from './OptionSelect'
import { useScene } from './sceneContext'

interface ProgressionProps {
  source: string
  currentPreset: Preset | undefined
  pickerGroups: PickerGroup[]
  pickerHint?: string
  onChoose: (source: string) => void
  linkGroove: boolean
  onToggleLinkGroove: () => void
  onVary: () => void
}

interface CompingProps {
  chordSound: string
  onChordSound: (sound: string) => void
  chordRhythm: string
  onChordRhythm: (rhythm: string) => void
  changes: string
  onChanges: (changes: string) => void
  phrase: string
  onPhrase: (phrase: string) => void
}

interface Props {
  tuning: { id: string; onChange: (id: string) => void }
  length: number
  onLength: (length: number) => void
  progression: ProgressionProps
  comping: CompingProps
}

// Everything that only shapes the chords. The Chords section header mounts it.
export function ChordControls({ length, onLength, progression, comping, tuning }: Props) {
  const { view, meter } = useScene()
  return (
    <Group gap="sm" wrap="wrap">
      <div className="chord-picker">
        <ProgressionPicker
          value={progression.source}
          label={sourceLabel(progression.source)}
          groups={progression.pickerGroups}
          hint={progression.pickerHint}
          onChoose={progression.onChoose}
        />
      </div>
      <ToolButton
        label="Link bass and drums to the progression preset"
        tip={
          progression.linkGroove
            ? `Presets also set bass and drums${progression.currentPreset ? ` (${FEELS[feelOf(progression.currentPreset)].name} groove)` : ''}`
            : 'Presets leave bass and drums alone'
        }
        icon={progression.linkGroove ? IconLink : IconUnlink}
        pressed={progression.linkGroove}
        onClick={progression.onToggleLinkGroove}
      />
      <NumberInput
        w={88}
        size="xs"
        aria-label="Number of chords"
        leftSection={
          <Text fz="xs" c="dimmed" fw={600}>
            Chords
          </Text>
        }
        leftSectionWidth={46}
        min={2}
        max={MAX_SLOTS}
        clampBehavior="strict"
        allowDecimal={false}
        value={length}
        onChange={(v) => {
          const n = Math.min(MAX_SLOTS, Math.max(2, Number(v) || 2))
          if (n === length) return
          onLength(n)
        }}
      />
      <ResponsiveButton label="Vary unlocked" icon={IconWand} compact onClick={progression.onVary} />
      <MoreMenu>
        <OptionSelect
          label="Chord sound"
          inMenu
          leftSection={<IconVolume size={16} />}
          data={namedOptions(CHORD_SOUNDS)}
          value={comping.chordSound}
          onChange={comping.onChordSound}
        />
        <OptionSelect
          label="Chord rhythm"
          inMenu
          leftSection={<IconMetronome size={16} />}
          data={genreOptions(forMeter(CHORD_RHYTHMS, meter, comping.chordRhythm))}
          value={comping.chordRhythm}
          onChange={comping.onChordRhythm}
        />
        <OptionSelect
          label="Chord changes"
          inMenu
          leftSection={<IconArrowsRightLeft size={16} />}
          data={namedOptions(forMeter(CHANGE_PATTERNS, meter, comping.changes))}
          value={comping.changes}
          onChange={comping.onChanges}
        />
        <OptionSelect
          label="Rhythm across chords"
          inMenu
          leftSection={<IconStairsUp size={16} />}
          data={namedOptions(RHYTHM_PHRASES)}
          value={comping.phrase}
          onChange={comping.onPhrase}
        />
        {view !== 'piano' && (
          <OptionSelect
            label="Guitar tuning"
            inMenu
            leftSection={<IconGuitarPick size={16} />}
            data={namedOptions(TUNINGS)}
            value={tuning.id}
            onChange={tuning.onChange}
          />
        )}
      </MoreMenu>
    </Group>
  )
}
