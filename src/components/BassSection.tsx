import { Button, Card, Group, Select, SimpleGrid, Stack, Switch, Text, Tooltip } from '@mantine/core'
import { IconInfoCircle, IconRefresh } from '@tabler/icons-react'
import { BASS_SOUNDS } from '../audio'
import type { Position } from '../hooks/usePlayhead'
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
import { toneOfPc, type Chord } from '../theory/chords'
import { mod, noteName, spell, type SpelledNote } from '../theory/notes'
import { stringName } from '../voicing/guitar'
import { keyboardRange } from '../voicing/piano'
import { BassTab } from './BassTab'
import type { View } from './ChordCard'
import { Fretboard, type NeckMark } from './Fretboard'
import { genreOptions, namedOptions } from './selectData'
import { Piano, type KeyMark } from './Piano'
import { Section } from './Section'
import { GRID_COLS, GRID_GAP } from './tabLayout'

const STYLE_GROUPS: [string, BassStyle[]][] = [
  ['Basics', ['pedal', 'root-fifth', 'octave', 'arpeggio', 'smooth']],
  ['Jazz', ['walking', 'two-feel']],
  ['Groove', ['anticipation', 'boogie', 'funk']],
]

const STYLE_HINTS: Record<BassStyle, string> = {
  pedal: 'Root only.',
  'root-fifth': 'Root, then the 5th or the octave.',
  octave: 'Root and octave, alternating.',
  arpeggio: 'Chord tones as an arpeggio.',
  smooth: 'Closest chord tone to the last bass note (inversions).',
  walking: 'Quarter notes walking to the next root.',
  'two-feel': 'Root and 5th on half notes, lead-in on beat 4.',
  anticipation: 'Next root played early, tied over the bar.',
  boogie: 'R 3 5 6 ♭7 and back, blues style.',
  funk: 'Root, octave and 7th in 16ths with ghost notes.',
}

const STYLE_LABELS: Record<BassStyle, string> = {
  pedal: 'Pedal',
  'root-fifth': 'Root-fifth',
  octave: 'Octaves',
  arpeggio: 'Arpeggio',
  smooth: 'Smooth line',
  walking: 'Walking',
  'two-feel': 'Two-feel',
  anticipation: 'Anticipation',
  boogie: 'Boogie',
  funk: 'Funk',
}

interface Props {
  position?: Position
  showTab: boolean
  showRhythm: boolean
  chordLengths: number[]
  chords: Chord[]
  scale: SpelledNote[]
  line: BassNote[][]
  style: BassStyle
  onStyle: (style: BassStyle) => void
  withBass: boolean
  onWithBass: (on: boolean) => void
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
  view: View
  playing: number | null
}

function nameOf(midi: number, chord: Chord, scale: SpelledNote[]) {
  const tone = toneOfPc(chord, midi) ?? scale.find((t) => t.pc === mod(midi, 12))
  if (tone) return noteName(tone)
  const below = scale.find((t) => t.pc === mod(midi - 1, 12))
  return noteName(below ? spell(below.letter, midi) : spell(chord.root.letter, midi))
}

interface CardProps {
  chord: Chord
  scale: SpelledNote[]
  notes: BassNote[]
  strings: number
  view: View
  playing: boolean
}

function BassCard({ chord, scale, notes, strings, view, playing }: CardProps) {
  const frets = notes.map((n) => n.fret)
  const lowest = Math.min(...frets)
  const lo = Math.max(0, lowest - 1)
  const from = lo <= 1 ? 0 : lo
  const columns = Math.max(5, Math.max(...frets) - lowest + 2)
  const to = from === 0 ? columns : from + columns - 1

  const neck = new Map<string, NeckMark>()
  const keys = new Map<number, KeyMark>()
  for (const n of notes) {
    const label = n.role === 'ghost' ? 'x' : nameOf(n.midi, chord, scale)
    const cell = `${n.string}:${n.fret}`
    if (!neck.has(cell)) neck.set(cell, { string: n.string, fret: n.fret, role: n.role, label })
    if (!keys.has(n.midi)) keys.set(n.midi, { role: n.role, label })
  }

  return (
    <Card withBorder radius="lg" padding="md" className={`bass-card ${playing ? 'playing' : ''}`}>
      <Stack gap="xs">
        <Group gap="xs" align="baseline">
          <Text fw={700} fz={20}>
            {chord.symbol}
          </Text>
          <Text c="dimmed" ff="Georgia, serif" fz="sm">
            {chord.roman}
          </Text>
        </Group>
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
  const { chords, scale, line } = props
  const tuning = BASS_TUNINGS[props.tuning].notes
  const ownRhythm = hasOwnRhythm(props.style)
  const jazzRelevant = props.style === 'walking' || props.style === 'two-feel'
  const labels = chords.map((chord, i) => {
    const first = line[i]?.find((n) => n.role !== 'ghost')
    return first && first.midi % 12 !== chord.root.pc
      ? `${chord.symbol}/${nameOf(first.midi, chord, scale)}`
      : chord.symbol
  })

  return (
    <Section
      title="Bass"
      aside={
        <Stack gap="xs" align="flex-end">
          <Group gap="md">
            <Select
              w={160}
              size="xs"
              allowDeselect={false}
              aria-label="Bass style"
              data={STYLE_GROUPS.map(([group, styles]) => ({
                group,
                items: styles.map((s) => ({ value: s, label: STYLE_LABELS[s] })),
              }))}
              value={props.style}
              onChange={(v) => v && props.onStyle(v as BassStyle)}
            />
            <Select
              w={160}
              size="xs"
              allowDeselect={false}
              aria-label="Bass rhythm"
              data={
                ownRhythm
                  ? [
                      {
                        group: `${STYLE_LABELS[props.style]} rhythms`,
                        items: (STYLE_RHYTHMS[props.style] ?? []).map((r) => ({ value: r.id, label: r.name })),
                      },
                    ]
                  : genreOptions(RHYTHMS)
              }
              value={ownRhythm ? (props.options.styleRhythm ?? defaultStyleRhythm(props.style)) : props.rhythm}
              onChange={(v) => {
                if (!v) return
                if (ownRhythm) props.onOptions({ ...props.options, styleRhythm: v })
                else props.onRhythm(v)
              }}
            />
            <Select
              w={150}
              size="xs"
              allowDeselect={false}
              aria-label="Bass sound"
              data={namedOptions(BASS_SOUNDS)}
              value={props.sound}
              onChange={(v) => v && props.onSound(v)}
            />
            <Select
              w={170}
              size="xs"
              allowDeselect={false}
              aria-label="Bass tuning"
              data={namedOptions(BASS_TUNINGS)}
              value={props.tuning}
              onChange={(v) => v && props.onTuning(v)}
            />
            <Button variant="light" size="xs" leftSection={<IconRefresh size={16} />} onClick={props.onRegenerate}>
              Regenerate unlocked
            </Button>
            <Switch
              label="Play with chords"
              color="violet"
              checked={props.withBass}
              onChange={(e) => props.onWithBass(e.currentTarget.checked)}
            />
          </Group>
          <Group gap="lg" wrap="wrap" justify="flex-end">
            <Switch
              size="sm"
              color="violet"
              label="Jazz approach notes"
              disabled={!jazzRelevant}
              checked={props.options.jazz}
              onChange={(e) => props.onOptions({ ...props.options, jazz: e.currentTarget.checked })}
            />
            <Switch
              size="sm"
              color="violet"
              label="Ending fill"
              checked={props.options.fill}
              onChange={(e) => props.onOptions({ ...props.options, fill: e.currentTarget.checked })}
            />
          </Group>
        </Stack>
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
        {props.showTab && (
          <BassTab
            strings={tuning.map(stringName)}
            labels={labels}
            chords={chords}
            line={line}
            playing={props.playing}
            locks={props.locks}
            onToggleLock={props.onToggleLock}
            onRegenerateBar={props.onRegenerateBar}
            lengths={props.chordLengths}
            rhythm={props.showRhythm}
            position={props.position}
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
              view={props.view}
              playing={props.playing === i}
            />
          ))}
        </SimpleGrid>
      </Stack>
    </Section>
  )
}
