import {
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
} from '@mantine/core'
import { IconInfoCircle, IconRefresh } from '@tabler/icons-react'
import { BASS_SOUNDS } from '../audio'
import type { HeardNote } from '../hooks/usePlayback'
import type { Signal } from '../util/signal'
import {
  BASS_TUNINGS,
  RHYTHMS,
  STYLE_RHYTHMS,
  defaultStyleRhythm,
  hasOwnRhythm,
  type BassNote,
  type BassOptions,
  type BassStyle,
} from '../theory/bass'
import { STYLE_GROUPS, STYLE_HINTS, STYLE_LABELS } from '../theory/bassTypes'
import { type Chord } from '../theory/chords'
import { type SpelledNote } from '../theory/notes'
import { toneOfDegree } from '../display/tones'
import { clsx } from '../util/clsx'
import { usePrefs, useToneContext } from '../hooks/usePrefs'
import { markOf } from '../theory/marks'
import { stringNames } from '../voicing/guitar'
import { keyboardRange } from '../voicing/piano'
import { BassTab } from './BassTab'
import { useScene, useToggleSelect, type View } from './sceneContext'
import { Fretboard, type NeckMark } from './Fretboard'
import { genreOptions, namedOptions } from './selectData'
import { fitsMeter, forMeter } from '../theory/time'
import { MoreMenu } from './MoreMenu'
import { Piano, type KeyMark } from './Piano'
import { ModuleShell } from './ModuleShell'
import { HeardStrip } from './compact/HeardStrip'
import { chordNoteTags } from './compact/noteTags'
import { nameOfNote } from '../theory/noteNames'
import { GRID_COLS, GRID_GAP } from './tabLayout'
import { OptionSelect } from './OptionSelect'

interface Props {
  line: BassNote[][]
  style: BassStyle
  onStyle: (style: BassStyle) => void
  onRegenerate: () => void
  rhythm: string
  tuning: string
  onTuning: (id: string) => void
  options: BassOptions
  onOptions: (options: BassOptions) => void
  onRhythm: (rhythm: string) => void
  onRegenerateBar: (bar: number) => void
  onToggleLock: (bar: number) => void
  locks: boolean[]
  sound: string
  onSound: (sound: string) => void
  sounding: Signal<HeardNote | null>
}

interface CardProps {
  chord: Chord
  scale: SpelledNote[]
  notes: BassNote[]
  strings: number
  view: View
  active: boolean
  selected: boolean
  onSelect: () => void
}

function BassCard({ chord, scale, notes, strings, view, active, selected, onSelect }: CardProps) {
  const tones = useToneContext(scale)
  const frets = notes.map((n) => n.fret)
  const lowest = Math.min(...frets)
  const lo = Math.max(0, lowest - 1)
  const from = lo <= 1 ? 0 : lo
  const columns = Math.max(5, Math.max(...frets) - lowest + 2)
  const to = from === 0 ? columns : from + columns - 1

  const neck = new Map<string, NeckMark>()
  const keys = new Map<number, KeyMark>()
  for (const n of notes) {
    const mark: KeyMark = {
      ...markOf(n.midi, tones, chord),
      label: n.role === 'ghost' ? 'x' : nameOfNote(n.midi, chord, scale),
      name: nameOfNote(n.midi, chord, scale),
      art: n.role === 'ghost' || n.role === 'approach' ? n.role : undefined,
    }
    const cell = `${n.string}:${n.fret}`
    if (!neck.has(cell)) neck.set(cell, { string: n.string, fret: n.fret, ...mark })
    if (!keys.has(n.midi)) keys.set(n.midi, mark)
  }

  return (
    <Card
      radius="lg"
      padding="md"
      data-tone={toneOfDegree(chord.degree)}
      className={clsx('bass-card tone-box pick', active && 'active')}
      onClick={onSelect}
    >
      <Stack gap="xs">
        <UnstyledButton aria-pressed={selected} className="bass-chord-name" style={{ alignSelf: 'flex-start' }}>
          <VisuallyHidden>Select </VisuallyHidden>
          <Group gap="xs" align="baseline">
            <Text fw={700} fz={20}>
              {chord.symbol}
            </Text>
            <Text c="dimmed" className="roman" fz="sm">
              {chord.roman}
            </Text>
          </Group>
        </UnstyledButton>
        {view !== 'piano' && (
          <Fretboard
            strings={strings}
            frets={[from, to]}
            marks={[...neck.values()]}
            label={`Bass line over ${chord.symbol}`}
            compact
            height={110}
          />
        )}
        {view !== 'guitar' && (
          <Piano
            marks={keys}
            range={keyboardRange([notes.map((n) => n.midi)])}
            label={`Bass line over ${chord.symbol}`}
            height={76}
          />
        )}
      </Stack>
    </Card>
  )
}

export function BassSection(props: Props) {
  const { line } = props
  const { noteColors } = usePrefs()
  const {
    chords,
    scale,
    chordLengths,
    chordSpans,
    meter,
    bar,
    pulse,
    view,
    showTab,
    showRhythm,
    playing,
    position,
    active,
    selected,
  } = useScene()
  const toggleSelect = useToggleSelect()
  const tuning = BASS_TUNINGS[props.tuning].notes
  const ownRhythm = hasOwnRhythm(props.style)
  const styleRhythm = props.options.styleRhythm ?? defaultStyleRhythm(props.style, meter)
  const rhythmName = ownRhythm
    ? (STYLE_RHYTHMS[props.style]?.find((r) => r.id === styleRhythm)?.name ?? styleRhythm)
    : (RHYTHMS[props.rhythm]?.name ?? props.rhythm)
  const jazzRelevant = props.style === 'walking' || props.style === 'two-feel'
  const labels = chords.map((chord, i) => {
    const first = line[i]?.find((n) => n.role !== 'ghost')
    return first && first.midi % 12 !== chord.root.pc
      ? `${chord.symbol}/${nameOfNote(first.midi, chord, scale)}`
      : chord.symbol
  })

  return (
    <ModuleShell
      id="bass"
      summary={
        <HeardStrip
          chords={chords}
          scaleNotes={scale}
          sounding={props.sounding}
          lengths={chordLengths}
          bar={bar}
          audible={chordSpans}
          active={playing !== null}
          notes={chordNoteTags(
            line.map((notes) => notes.filter((n) => n.role !== 'ghost').map((n) => n.midi)),
            chords,
            scale,
            noteColors,
          )}
          options={[
            { label: 'Sound', value: BASS_SOUNDS[props.sound]?.name ?? props.sound },
            { label: 'Rhythm', value: rhythmName },
            { label: 'Style', value: STYLE_LABELS[props.style] },
          ]}
        />
      }
      channel={{ bus: 'bass', label: 'Bass' }}
      aside={
        <Group gap="sm" justify="flex-end">
          <OptionSelect
            w={160}
            size="xs"
            aria-label="Bass style"
            data={STYLE_GROUPS.map(([group, styles]) => ({
              group,
              items: styles.map((s) => ({ value: s, label: STYLE_LABELS[s] })),
            }))}
            value={props.style}
            onChange={(v) => props.onStyle(v as BassStyle)}
          />
          <Button variant="light" size="xs" leftSection={<IconRefresh size={14} />} onClick={props.onRegenerate}>
            Regenerate unlocked
          </Button>
          <MoreMenu width={260}>
            <OptionSelect
              label="Rhythm"
              size="xs"
              inMenu
              data={
                ownRhythm
                  ? [
                      {
                        group: `${STYLE_LABELS[props.style]} rhythms`,
                        items: (STYLE_RHYTHMS[props.style] ?? [])
                          .filter((r) => r.id === styleRhythm || fitsMeter(r, meter))
                          .map((r) => ({ value: r.id, label: r.name })),
                      },
                    ]
                  : genreOptions(forMeter(RHYTHMS, meter, props.rhythm))
              }
              value={ownRhythm ? styleRhythm : props.rhythm}
              onChange={(v) => {
                if (ownRhythm) props.onOptions({ ...props.options, styleRhythm: v })
                else props.onRhythm(v)
              }}
            />
            <OptionSelect
              label="Bass sound"
              size="xs"
              inMenu
              data={namedOptions(BASS_SOUNDS)}
              value={props.sound}
              onChange={props.onSound}
            />
            <OptionSelect
              label="Tuning"
              size="xs"
              inMenu
              data={namedOptions(BASS_TUNINGS)}
              value={props.tuning}
              onChange={props.onTuning}
            />
            <Switch
              size="sm"
              label="Jazz approach notes"
              disabled={!jazzRelevant}
              checked={props.options.jazz}
              onChange={(e) => props.onOptions({ ...props.options, jazz: e.currentTarget.checked })}
            />
            <Switch
              size="sm"
              label="Ending fill"
              checked={props.options.fill}
              onChange={(e) => props.onOptions({ ...props.options, fill: e.currentTarget.checked })}
            />
          </MoreMenu>
        </Group>
      }
    >
      <Stack gap="md">
        <div className="info-box">
          <div className="info-item">
            <Tooltip label="Bass style" openDelay={200} withArrow>
              <span className="info-icon">
                <IconInfoCircle size={14} />
              </span>
            </Tooltip>
            <Text fz="xs" c="dimmed" span className="style-hint">
              <b>{STYLE_LABELS[props.style]}:</b> {STYLE_HINTS[props.style]}
            </Text>
          </div>
        </div>
        {showTab && (
          <BassTab
            strings={stringNames(tuning)}
            labels={labels}
            scale={scale}
            chords={chords}
            line={line}
            active={active}
            onSelect={toggleSelect}
            selected={selected}
            locks={props.locks}
            onToggleLock={props.onToggleLock}
            onRegenerateBar={props.onRegenerateBar}
            lengths={chordLengths}
            spans={chordSpans}
            bar={bar}
            pulse={pulse}
            rhythm={showRhythm}
            position={position}
          />
        )}
        <SimpleGrid cols={GRID_COLS} spacing={GRID_GAP}>
          {chords.map((chord, i) => (
            <BassCard
              key={i}
              chord={chord}
              scale={scale}
              notes={line[i] ?? []}
              strings={tuning.length}
              view={view}
              active={active === i}
              selected={selected === i}
              onSelect={() => toggleSelect(i)}
            />
          ))}
        </SimpleGrid>
      </Stack>
    </ModuleShell>
  )
}
