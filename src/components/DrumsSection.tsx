import { Badge, Button, Group, Select, Switch, Text, UnstyledButton } from '@mantine/core'
import { IconRestore } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { DRUM_KITS, audioTime } from '../audio'
import { DRUM_PATTERNS, DRUM_VOICES, VOICE_LABELS, type DrumVoice, type Hit } from '../theory/drums'
import { Section } from './Section'

interface Props {
  pattern: string
  onPattern: (id: string) => void
  kit: string
  onKit: (id: string) => void
  rows: Record<DrumVoice, Hit[]>
  edited: boolean
  onToggle: (voice: DrumVoice, step: number) => void
  onReset: () => void
  withDrums: boolean
  onWithDrums: (on: boolean) => void
  playing: number | null
  barStart: number
  bpm: number
}

export function DrumsSection(props: Props) {
  const steps = props.rows.kick.length
  const perBeat = steps / 4
  const [step, setStep] = useState<number | null>(null)

  useEffect(() => {
    if (props.playing === null) return
    let frame = 0
    const bar = (60 / props.bpm) * 4
    const loop = () => {
      const elapsed = audioTime() - props.barStart
      setStep(elapsed >= 0 && elapsed < bar ? Math.floor(elapsed / (bar / steps)) : null)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [props.playing, props.barStart, props.bpm, steps])

  const current = props.playing === null ? null : step
  const genres = [...new Set(Object.values(DRUM_PATTERNS).map((p) => p.genre))]

  return (
    <Section
      title="Drums"
      aside={
        <Group gap="md">
          <Select
            w={170}
            size="xs"
            allowDeselect={false}
            aria-label="Drum kit"
            data={Object.entries(DRUM_KITS).map(([value, k]) => ({ value, label: k.name }))}
            value={props.kit}
            onChange={(v) => v && props.onKit(v)}
          />
          <Select
            w={190}
            size="xs"
            allowDeselect={false}
            aria-label="Drum pattern"
            maxDropdownHeight={360}
            data={genres.map((group) => ({
              group,
              items: Object.entries(DRUM_PATTERNS)
                .filter(([, p]) => p.genre === group)
                .map(([value, p]) => ({ value, label: p.name })),
            }))}
            value={props.pattern}
            onChange={(v) => v && props.onPattern(v)}
          />
          {props.edited && (
            <Button variant="subtle" size="xs" leftSection={<IconRestore size={14} />} onClick={props.onReset}>
              Reset pattern
            </Button>
          )}
          <Switch
            label="Play with chords"
            color="violet"
            checked={props.withDrums}
            onChange={(e) => props.onWithDrums(e.currentTarget.checked)}
          />
        </Group>
      }
    >
      <Group gap="xs" mb="sm">
        <Text fz="sm" c="dimmed">
          Click a step to cycle: hit, accent (full color), ghost (faint), off.
        </Text>
        {props.edited && (
          <Badge variant="light" color="gray" size="sm">
            edited
          </Badge>
        )}
      </Group>
      <div className="neck-scroll">
        <div className="drum-grid" style={{ gridTemplateColumns: `90px repeat(${steps}, minmax(22px, 1fr))` }}>
          {DRUM_VOICES.map((voice) => (
            <div key={voice} className="drum-row">
              <Text fz="xs" fw={600} c="dimmed" className="drum-label">
                {VOICE_LABELS[voice]}
              </Text>
              {props.rows[voice].map((hit, k) => (
                <UnstyledButton
                  key={k}
                  aria-label={`${VOICE_LABELS[voice]} step ${k + 1}: ${hit === 'X' ? 'accent' : hit === 'x' ? 'hit' : hit === 'g' ? 'ghost' : 'off'}`}
                  className={[
                    'drum-cell',
                    `hit-${{ '.': 'off', g: 'ghost', x: 'normal', X: 'accent' }[hit]}`,
                    k % perBeat === 0 ? 'beat-start' : '',
                    Math.floor(k / perBeat) % 2 === 1 ? 'odd-beat' : '',
                    current === k ? 'current' : '',
                    `voice-${voice}`,
                  ].join(' ')}
                  onClick={() => props.onToggle(voice, k)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </Section>
  )
}
