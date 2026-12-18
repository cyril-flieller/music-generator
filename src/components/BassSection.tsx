import { Button, Card, Group, Select, SimpleGrid, Stack, Switch, Text } from '@mantine/core'
import { IconInfoCircle, IconRefresh } from '@tabler/icons-react'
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
import { BassTab } from './BassTab'
import type { View } from './ChordCard'
import { stringName } from '../voicing/guitar'
import { Fretboard, type NeckMark } from './Fretboard'
import { Piano, type KeyMark } from './Piano'
import { Section } from './Section'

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
  sounds: { value: string; label: string }[]
  view: View
  playing: number | null
}

function nameOf(midi: number, chord: Chord, scale: SpelledNote[]) {
  const tone = toneOfPc(chord, midi) ?? scale.find((t) => t.pc === mod(midi, 12))
  if (tone) return noteName(tone)
  const below = scale.find((t) => t.pc === mod(midi - 1, 12))
  return noteName(below ? spell(below.letter, midi) : spell(chord.root.letter, midi))
}

function keyboardRange(line: BassNote[][]): [number, number] {
  const all = line.flat().map((n) => n.midi)
  const lo = Math.floor(Math.min(...all) / 12) * 12
  const hi = Math.max(Math.ceil((Math.max(...all) + 1) / 12) * 12 - 1, lo + 23)
  return [lo, hi]
}

export function BassSection(props: Props) {
  const { chords, scale, line, view } = props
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
        <Stack gap="xs">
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
                  : [...new Set(Object.values(RHYTHMS).map((r) => r.genre))].map((group) => ({
                      group,
                      items: Object.entries(RHYTHMS)
                        .filter(([, r]) => r.genre === group)
                        .map(([value, r]) => ({ value, label: r.name })),
                    }))
              }
              maxDropdownHeight={360}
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
              data={props.sounds}
              value={props.sound}
              onChange={(v) => v && props.onSound(v)}
            />
            <Select
              w={170}
              size="xs"
              allowDeselect={false}
              aria-label="Bass tuning"
              data={Object.entries(BASS_TUNINGS).map(([value, t]) => ({ value, label: t.name }))}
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
          <Group justify="space-between" wrap="nowrap" gap="lg" align="center" style={{ width: 0, minWidth: '100%' }}>
            <Group gap={6} wrap="nowrap" className="style-hint">
              <IconInfoCircle size={14} style={{ flexShrink: 0 }} />
              <Text fz="xs" truncate="end">
                <b>{STYLE_LABELS[props.style]}:</b> {STYLE_HINTS[props.style]}
              </Text>
            </Group>
            <Group gap="lg" wrap="nowrap" style={{ flexShrink: 0 }}>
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
          </Group>
        </Stack>
      }
    >
      <Stack gap="md">
        <BassTab
          strings={BASS_TUNINGS[props.tuning].notes.map(stringName)}
          labels={labels}
          chords={chords}
          line={line}
          playing={props.playing}
          locks={props.locks}
          onToggleLock={props.onToggleLock}
          onRegenerateBar={props.onRegenerateBar}
        />
        <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }} spacing="md">
          {chords.map((chord, i) => {
            const notes = line[i] ?? []
            const frets = notes.map((n) => n.fret)
            const lo = Math.max(0, Math.min(...frets) - 1)
            const from = lo <= 1 ? 0 : lo
            const columns = Math.max(5, Math.max(...frets) - Math.min(...frets) + 2)
            const to = from === 0 ? columns : from + columns - 1
            const label = (n: BassNote) => (n.role === 'ghost' ? 'x' : nameOf(n.midi, chord, scale))
            const neckCells = new Map<string, NeckMark>()
            const keys = new Map<number, KeyMark>()
            for (const n of notes) {
              const cell = `${n.string}:${n.fret}`
              if (!neckCells.has(cell))
                neckCells.set(cell, { string: n.string, fret: n.fret, role: n.role, label: label(n) })
              if (!keys.has(n.midi)) keys.set(n.midi, { role: n.role, label: label(n) })
            }
            const neck = [...neckCells.values()]
            return (
              <Card
                key={i}
                withBorder
                radius="lg"
                padding="md"
                className={`bass-card ${props.playing === i ? 'playing' : ''}`}
              >
                <Stack gap="xs">
                  <Group justify="space-between" align="center" wrap="nowrap">
                    <Group gap="xs" align="baseline">
                      <Text fw={700} fz={20}>
                        {chord.symbol}
                      </Text>
                      <Text c="dimmed" ff="Georgia, serif" fz="sm">
                        {chord.roman}
                      </Text>
                    </Group>
                  </Group>
                  {view !== 'piano' && (
                    <Fretboard
                      strings={BASS_TUNINGS[props.tuning].notes.length}
                      frets={[from, to]}
                      marks={neck}
                      label={`Bass line over ${chord.symbol}`}
                      compact
                      height={110}
                    />
                  )}
                  {view !== 'guitar' && (
                    <Piano
                      marks={keys}
                      range={keyboardRange([notes])}
                      label={`Bass line over ${chord.symbol}`}
                      height={76}
                    />
                  )}
                </Stack>
              </Card>
            )
          })}
        </SimpleGrid>
      </Stack>
    </Section>
  )
}
