import { Button, Text } from '@mantine/core'
import { IconArrowsShuffle, IconLock, IconLockOpen, IconMetronome } from '@tabler/icons-react'
import type { ReactNode, Ref } from 'react'
import { buildChord, validTypes, type Chord, type ChordType, type Quality } from '../theory/chords'
import { noteName } from '../theory/notes'
import { CHORD_RHYTHMS } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import { forMeter, type Meter } from '../theory/time'
import { OptionSelect } from './OptionSelect'
import { genreOptions } from './selectData'
import { ToolButton } from './ToolButton'

const SAME = '__same'

// A type button shows what the type adds to the root, which the card already names. A bare triad says its quality.
const QUALITY: Record<string, string> = { '': 'maj', '°': 'dim', '+': 'aug' }
// A triad that is not the one of the key is chosen here, by its third.
const QUALITY_CHOICES: [Quality | null, string][] = [
  [null, 'From the key'],
  ['major', 'Major'],
  ['minor', 'Minor'],
]

const suffixOf = (chord: Chord) => {
  const root = noteName(chord.root)
  const rest = chord.symbol.startsWith(root) ? chord.symbol.slice(root.length) : chord.symbol
  return QUALITY[rest] ?? rest.replace(/[()]/g, '')
}

interface Props {
  chord: Chord
  slot: Slot
  scale: SpelledNote[]
  rerollHint: string
  rhythm: string | null
  meter?: Meter
  panel: Ref<HTMLDivElement>
  onToggleLock: () => void
  onReroll: () => void
  onSetType: (type: ChordType) => void
  onSetQuality: (quality: Quality | null) => void
  onSetDegree: (degree: number) => void
  onRhythm: (rhythm: string | null) => void
  onSelectOpen: (open: boolean) => void
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'opt-field wide' : 'opt-field'}>
      <Text fz={10} fw={700} c="dimmed" tt="uppercase" lh={1}>
        {label}
      </Text>
      {children}
    </div>
  )
}

// What opens from the card's settings button. It replaces the card's body and sits on the card's own surface: the
// only grey in it is the buttons and the pickers.
export function ChordOptions(props: Props) {
  const { chord, slot, scale } = props
  return (
    <div className="card-options" role="group" aria-label={`${chord.symbol} options`} ref={props.panel}>
      <div className="opt-grid">
        <div className="opt-actions">
          <ToolButton
            label={slot.locked ? 'Unlock chord' : 'Lock chord'}
            icon={slot.locked ? IconLock : IconLockOpen}
            size="lg"
            active={slot.locked}
            onClick={props.onToggleLock}
          />
          <ToolButton
            label="Reroll chord"
            tip={props.rerollHint}
            icon={IconArrowsShuffle}
            size="lg"
            disabled={slot.locked}
            onClick={props.onReroll}
          />
        </div>
        <Field label="Root" wide>
          <div className="opt-picks">
            {scale.map((_, d) => {
              const option = buildChord(scale, d, slot.type)
              return (
                <Button
                  key={d}
                  size="compact-xs"
                  variant="light"
                  color="gray"
                  className="opt-btn opt-pick"
                  data-active={chord.degree === d || undefined}
                  aria-pressed={chord.degree === d}
                  aria-label={option.symbol}
                  title={`${option.symbol} · ${option.roman}`}
                  onClick={() => props.onSetDegree(d)}
                >
                  {noteName(scale[d])}
                </Button>
              )
            })}
          </div>
        </Field>
        <Field label="Type" wide>
          <div className="opt-picks">
            {validTypes(scale, chord.degree, chord.quality).map((t) => (
              <Button
                key={t}
                aria-label={buildChord(scale, chord.degree, t, chord.quality).symbol}
                title={buildChord(scale, chord.degree, t, chord.quality).symbol}
                size="compact-xs"
                variant="light"
                color="gray"
                className="opt-btn opt-pick"
                data-active={chord.type === t || undefined}
                aria-pressed={chord.type === t}
                onClick={() => props.onSetType(t)}
              >
                {suffixOf(buildChord(scale, chord.degree, t, chord.quality))}
              </Button>
            ))}
          </div>
        </Field>
        <Field label="Quality" wide>
          <div className="opt-picks quality" role="group" aria-label="Chord quality">
            {QUALITY_CHOICES.map(([quality, label]) => (
              <Button
                key={label}
                size="compact-xs"
                variant="light"
                color="gray"
                className="opt-btn opt-choice"
                data-active={(chord.quality ?? null) === quality || undefined}
                aria-pressed={(chord.quality ?? null) === quality}
                onClick={() => props.onSetQuality(quality)}
              >
                {label}
              </Button>
            ))}
          </div>
        </Field>
        <Field label="Rhythm" wide>
          <OptionSelect
            size="xs"
            variant="filled"
            aria-label="Rhythm for this chord"
            leftSection={<IconMetronome size={14} />}
            data={[
              { group: 'Progression', items: [{ value: SAME, label: 'Same as progression' }] },
              ...genreOptions(forMeter(CHORD_RHYTHMS, props.meter, props.rhythm ?? undefined)),
            ]}
            value={props.rhythm ?? SAME}
            onChange={(v) => props.onRhythm(v === SAME ? null : v)}
            onDropdownOpen={() => props.onSelectOpen(true)}
            onDropdownClose={() => props.onSelectOpen(false)}
          />
        </Field>
      </div>
    </div>
  )
}
