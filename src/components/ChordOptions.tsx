import { Button, Switch, Text } from '@mantine/core'
import { IconArrowsShuffle, IconLock, IconLockOpen, IconMetronome } from '@tabler/icons-react'
import type { ReactNode, Ref } from 'react'
import {
  buildChord,
  seventhsOf,
  validTypes,
  type Alter,
  type Chord,
  type ChordType,
  type Quality,
  type Seventh,
} from '../theory/chords'
import { markingOf } from '../theory/dynamics'
import { noteName } from '../theory/notes'
import { CHORD_RHYTHMS } from '../theory/comping'
import type { SpelledNote } from '../theory/notes'
import type { Slot } from '../theory/presets'
import { forMeter, type Meter } from '../theory/time'
import { DraftNumberInput } from './DraftInputs'
import { OptionSelect } from './OptionSelect'
import { genreOptions } from './selectData'
import { ToolButton } from './ToolButton'

const SAME = '__same'

// A type button shows what the type adds to the root, which the card already names. A bare triad says its quality.
const QUALITY: Record<string, string> = { '': 'maj', '°': 'dim', '+': 'aug' }
// A chord that is not the one of the key is built here: the triad it sits on, a flat or sharp root, its seventh.
const QUALITY_CHOICES: [Quality | null, string][] = [
  [null, 'From the key'],
  ['major', 'Major'],
  ['minor', 'Minor'],
  ['dim', 'Dim'],
  ['aug', 'Aug'],
]
const ALTER_CHOICES: [Alter | null, string, string][] = [
  [-1, '♭', 'Flat root'],
  [null, '♮', 'Natural root'],
  [1, '♯', 'Sharp root'],
]
const SEVENTH_CHOICES: Record<Seventh, [string, string]> = {
  dominant: ['♭7', 'Dominant seventh'],
  major: ['maj7', 'Major seventh'],
  minor: ['°7', 'Diminished seventh'],
}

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
  onSetAlter: (alter: Alter | null) => void
  onSetSeventh: (seventh: Seventh) => void
  onSetDegree: (degree: number) => void
  onRhythm: (rhythm: string | null) => void
  onDynamic: (level: number | null) => void
  onTie: (tie: boolean) => void
  last?: boolean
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
  const built = { quality: chord.quality, alter: chord.alter }
  const sevenths = chord.seventh && chord.quality ? seventhsOf(chord.type, chord.quality) : []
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
          <div className="opt-picks" role="group" aria-label="Chord root">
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
        <Field label="Root shift" wide>
          <div className="opt-picks choices" role="group" aria-label="Chord root shift">
            {ALTER_CHOICES.map(([alter, label, name]) => (
              <Button
                key={name}
                size="compact-xs"
                variant="light"
                color="gray"
                className="opt-btn opt-choice"
                aria-label={name}
                data-active={(chord.alter ?? null) === alter || undefined}
                aria-pressed={(chord.alter ?? null) === alter}
                onClick={() => props.onSetAlter(alter)}
              >
                {label}
              </Button>
            ))}
          </div>
        </Field>
        <Field label="Quality" wide>
          <div className="opt-picks choices" role="group" aria-label="Chord quality">
            {QUALITY_CHOICES.map(([quality, label]) => (
              <Button
                key={label}
                size="compact-xs"
                variant="light"
                color="gray"
                className="opt-btn opt-choice"
                data-active={(chord.quality ?? null) === quality || undefined}
                aria-pressed={(chord.quality ?? null) === quality}
                disabled={quality === null && chord.alter !== undefined}
                onClick={() => props.onSetQuality(quality)}
              >
                {label}
              </Button>
            ))}
          </div>
        </Field>
        <Field label="Type" wide>
          <div className="opt-picks" role="group" aria-label="Chord type">
            {validTypes(scale, chord.degree, built).map((t) => (
              <Button
                key={t}
                aria-label={buildChord(scale, chord.degree, t, built).symbol}
                title={buildChord(scale, chord.degree, t, built).symbol}
                size="compact-xs"
                variant="light"
                color="gray"
                className="opt-btn opt-pick"
                data-active={chord.type === t || undefined}
                aria-pressed={chord.type === t}
                onClick={() => props.onSetType(t)}
              >
                {suffixOf(buildChord(scale, chord.degree, t, built))}
              </Button>
            ))}
          </div>
        </Field>
        {sevenths.length > 1 && (
          <Field label="Seventh" wide>
            <div className="opt-picks choices" role="group" aria-label="Chord seventh">
              {sevenths.map((seventh) => (
                <Button
                  key={seventh}
                  size="compact-xs"
                  variant="light"
                  color="gray"
                  className="opt-btn opt-choice"
                  aria-label={SEVENTH_CHOICES[seventh][1]}
                  data-active={chord.seventh === seventh || undefined}
                  aria-pressed={chord.seventh === seventh}
                  onClick={() => props.onSetSeventh(seventh)}
                >
                  {SEVENTH_CHOICES[seventh][0]}
                </Button>
              ))}
            </div>
          </Field>
        )}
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
        <Field label="Dynamic">
          <div className="opt-dynamic">
            <DraftNumberInput
              w={84}
              size="xs"
              aria-label="Chord dynamic"
              suffix="%"
              min={1}
              max={100}
              step={5}
              allowDecimal={false}
              allowNegative={false}
              value={Math.round((slot.dynamic ?? 1) * 100)}
              onCommit={(v) => props.onDynamic(v / 100)}
            />
            <Text fz="sm" fw={700} fs="italic" c="dimmed" className="opt-marking" aria-hidden="true">
              {markingOf(slot.dynamic ?? 1)}
            </Text>
          </div>
        </Field>
        <Field label="Tie">
          <div className="opt-dynamic">
            <Switch
              size="xs"
              label="To next chord"
              aria-label="Tie to next chord"
              disabled={props.last}
              checked={slot.tie === true && !props.last}
              onChange={(e) => props.onTie(e.currentTarget.checked)}
            />
          </div>
        </Field>
      </div>
    </div>
  )
}
