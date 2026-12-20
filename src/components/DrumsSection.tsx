import { Badge, Button, Group, Text } from '@mantine/core'
import { IconRestore } from '@tabler/icons-react'
import { useState } from 'react'
import { DRUM_KITS, audioTime } from '../audio'
import { HIT_LOOK } from '../display/hits'
import { useFrame } from '../hooks/useFrame'
import { useRovingGrid } from '../hooks/useRovingGrid'
import { clsx } from '../util/clsx'
import { useScene } from './sceneContext'
import { DRUM_PATTERNS, DRUM_VOICES, VOICE_LABELS, type DrumVoice } from '../theory/drums'
import { forMeter, pulseCount } from '../theory/time'
import { MoreMenu } from './MoreMenu'
import { genreOptions, namedOptions } from './selectData'
import { ModuleShell } from './ModuleShell'
import { DrumsSummary } from './compact/DrumsSummary'
import { OptionSelect } from './OptionSelect'

interface Props {
  pattern: string
  onPattern: (id: string) => void
  kit: string
  onKit: (id: string) => void
  edited: boolean
  onToggle: (voice: DrumVoice, step: number) => void
  onReset: () => void
  barStart: number
  bpm: number
}

export function DrumsSection(props: Props) {
  const { derived, chordLengths, meter, bar, playing, position } = useScene()
  const rows = derived.drumRows
  const steps = rows.kick.length
  // The steps are grouped by felt beat: 4 in 4/4, 3 in 3/4, 2 in 6/8. A pattern that does not split evenly over them is
  // drawn as one block.
  const pulses = pulseCount(meter)
  const groups = Number.isInteger(steps / pulses) ? pulses : 1
  const perGroup = steps / groups
  const groupColumns = `repeat(${perGroup}, minmax(var(--drum-cell), 1fr))`
  const columns = `var(--drum-label) ${Array.from({ length: groups }, () => groupColumns).join(' var(--beat-gap) ')}`
  const [step, setStep] = useState<number | null>(null)
  const roving = useRovingGrid({
    bounds: { rowMin: 0, rowMax: DRUM_VOICES.length - 1, colMin: 0, colMax: steps - 1 },
    initial: { row: 0, col: 0 },
    onActivate: ({ row, col }) => props.onToggle(DRUM_VOICES[row], col),
  })

  useFrame(() => {
    const length = (60 / props.bpm) * bar
    const elapsed = audioTime() - props.barStart
    setStep(elapsed >= 0 && elapsed < length ? Math.floor(elapsed / (length / steps)) : null)
  }, playing !== null)

  const current = playing === null ? null : step

  return (
    <ModuleShell
      id="drums"
      summary={
        <DrumsSummary
          rows={rows}
          lengths={chordLengths}
          bar={bar}
          position={position}
          playing={playing !== null}
          kitName={DRUM_KITS[props.kit]?.name ?? props.kit}
          options={[
            { label: 'Sound', value: DRUM_KITS[props.kit]?.name ?? props.kit },
            { label: 'Rhythm', value: DRUM_PATTERNS[props.pattern]?.name ?? props.pattern },
          ]}
        />
      }
      channel={{ bus: 'drums', label: 'Drums' }}
      aside={
        <Group gap="sm">
          <OptionSelect
            w={190}
            size="xs"
            aria-label="Drum pattern"
            data={genreOptions(forMeter(DRUM_PATTERNS, meter, props.pattern))}
            value={props.pattern}
            onChange={props.onPattern}
          />
          {props.edited && (
            <Button variant="subtle" size="xs" leftSection={<IconRestore size={14} />} onClick={props.onReset}>
              Reset pattern
            </Button>
          )}
          <MoreMenu width={260}>
            <OptionSelect
              label="Drum kit"
              size="xs"
              inMenu
              data={namedOptions(DRUM_KITS)}
              value={props.kit}
              onChange={props.onKit}
            />
          </MoreMenu>
        </Group>
      }
    >
      <Group gap="xs" mb="sm">
        <Text fz="sm" c="dimmed">
          Click a step, or focus it and press Enter, to cycle: hit, accent (full color), ghost (faint), off. Arrow keys
          move between steps.
        </Text>
        {props.edited && (
          <Badge variant="light" color="gray" size="sm">
            edited
          </Badge>
        )}
      </Group>
      <div className="neck-scroll">
        <div
          className="drum-grid"
          role="grid"
          aria-label="Drum steps"
          style={{ gridTemplateColumns: columns }}
          {...roving.gridProps}
        >
          {DRUM_VOICES.map((voice, row) => (
            <div key={voice} className="drum-row" role="row">
              <Text
                fw={600}
                c="dimmed"
                className="drum-label"
                role="rowheader"
                style={{ gridRow: row + 1, gridColumn: 1 }}
              >
                {VOICE_LABELS[voice]}
              </Text>
              {rows[voice].map((hit, k) => (
                <div
                  key={k}
                  role="gridcell"
                  aria-label={`${VOICE_LABELS[voice]}, step ${k + 1}, ${HIT_LOOK[hit].name}`}
                  {...roving.cellProps(row, k)}
                  className={clsx(
                    'drum-cell',
                    HIT_LOOK[hit].className,
                    Math.floor(k / perGroup) % 2 === 1 && 'odd-beat',
                    current === k && 'current',
                    `voice-${voice}`,
                  )}
                  style={{ gridRow: row + 1, gridColumn: 2 + k + Math.floor(k / perGroup) }}
                  onClick={() => props.onToggle(voice, k)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </ModuleShell>
  )
}
