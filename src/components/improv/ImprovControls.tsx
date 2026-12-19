import { Chip, Group, Input, SegmentedControl, Stack, Switch, Text, Tooltip } from '@mantine/core'
import { IconMetronome, IconTimeline } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { MELODY_SOUNDS } from '../../audio'
import { IMPROV_RHYTHMS } from '../../theory/improvLine'
import { STRING_SET_LABELS, type NeckMode, type TriadView } from '../../theory/improvNeck'
import type { MelodyState } from '../../theory/melodyState'
import { positionLabel, type PositionShape, type PositionSystem } from '../../theory/neck'
import { MoreMenu } from '../MoreMenu'
import type { SceneMelody } from '../../song/types'
import { OptionSelect } from '../OptionSelect'
import { ResponsiveButton } from '../ResponsiveButton'
import { namedOptions } from '../selectData'

interface Props {
  options: SceneMelody
  state: MelodyState
  hasPenta: boolean
  keyPositions: PositionShape[]
  positionSystem: PositionSystem
  positionIndex: number
  // What the follow switch does with the chord being looked at.
  followHint: string
  onChange: (patch: Partial<SceneMelody>) => void
  onGenerate: () => void
}

// Helpers sit under their control, so the label stays short and the explanation is read where it applies.
const HELPER_AFTER = ['label', 'input', 'description', 'error'] as ('label' | 'input' | 'description' | 'error')[]

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="xs">
      <Text fz={10} fw={700} c="dimmed" tt="uppercase" lh={1}>
        {title}
      </Text>
      {children}
    </Stack>
  )
}

// The header holds the play mode, the pattern, the button that turns the melody into a track and the More menu, like the
// other modules. The rest of the melody's options sit in the menu, grouped by what they act on.
export function ImprovControls({
  options,
  state,
  hasPenta,
  keyPositions,
  positionSystem,
  positionIndex,
  followHint,
  onChange,
  onGenerate,
}: Props) {
  const { sound, rate, stringSets, triadView, context, follow } = options
  const { visible, scaleRole } = state
  const lastGroup = stringSets.length === 1
  const outside = (label: string) => (
    <Input.Wrapper label={label} size="xs">
      <SegmentedControl
        fullWidth
        size="xs"
        radius="md"
        value={context ? 'faint' : 'hide'}
        onChange={(v) => onChange({ context: v === 'faint' })}
        data={[
          { value: 'faint', label: 'Show faintly' },
          { value: 'hide', label: 'Hide' },
        ]}
        aria-label={label}
      />
    </Input.Wrapper>
  )
  return (
    <Group gap="sm" justify="flex-end">
      <Tooltip label="Changes the notes played" openDelay={300} withArrow>
        <SegmentedControl
          size="xs"
          radius="md"
          aria-label="Play mode"
          value={state.neckMode}
          onChange={(v) => onChange({ neckMode: v as NeckMode })}
          data={state.modes}
        />
      </Tooltip>
      <Tooltip label="What Play does on each chord" openDelay={300} withArrow>
        <OptionSelect
          className="melody-pattern"
          size="xs"
          aria-label="Melody pattern"
          data={state.patternOptions}
          value={state.arpId}
          onChange={(v) => onChange({ arp: v })}
        />
      </Tooltip>
      <ResponsiveButton
        compact
        label="Create track"
        tip="Write what Play would play into a new piano roll"
        icon={IconTimeline}
        onClick={onGenerate}
      />
      <MoreMenu width={260}>
        <Block title="Play">
          <OptionSelect
            label="Rhythm"
            size="xs"
            inMenu
            leftSection={<IconMetronome size={14} />}
            data={namedOptions(IMPROV_RHYTHMS)}
            value={rate}
            onChange={(v) => onChange({ rate: v })}
          />
          <OptionSelect
            label="Melody sound"
            size="xs"
            inMenu
            data={namedOptions(MELODY_SOUNDS)}
            value={sound}
            onChange={(v) => onChange({ sound: v })}
          />
        </Block>
        {visible.scaleType && (
          <Block title="Notes">
            {scaleRole === 'background' && (
              <Text fz="xs" fw={600}>
                Background scale
              </Text>
            )}
            <Input.Wrapper label="Scale type" size="xs">
              <SegmentedControl
                fullWidth
                size="xs"
                radius="md"
                value={state.penta && (hasPenta || state.follow === 'chord') ? 'penta' : 'full'}
                onChange={(v) => onChange({ penta: v === 'penta' })}
                data={[
                  { value: 'full', label: 'Full' },
                  { value: 'penta', label: 'Pentatonic', disabled: !hasPenta && state.follow === 'key' },
                ]}
                aria-label="Scale type"
              />
            </Input.Wrapper>
            <Switch
              size="sm"
              color="violet"
              label="Scale follows chords"
              description={followHint}
              checked={follow === 'chord'}
              onChange={(e) => onChange({ follow: e.currentTarget.checked ? 'chord' : 'key' })}
            />
            {scaleRole === 'background' && (
              <Text fz="xs" c="dimmed">
                These only change the drawing, not the notes played.
              </Text>
            )}
          </Block>
        )}
        {visible.position && (
          <Block title="Position">
            <OptionSelect
              label="Position"
              description="Keeps notes in this fret area"
              inputWrapperOrder={HELPER_AFTER}
              size="xs"
              inMenu
              data={keyPositions.map((p, i) => ({
                value: String(i),
                label: positionLabel(p, positionSystem),
                disabled: !p.available,
              }))}
              value={String(positionIndex)}
              onChange={(v) => onChange({ position: Number(v) })}
            />
            {outside('Notes outside the position')}
          </Block>
        )}
        {(visible.stringGroups || visible.triadView) && (
          <Block title="Triads">
            <Input.Wrapper
              label="String groups"
              size="xs"
              description="Triads are played on these strings. Keep at least one."
              inputWrapperOrder={HELPER_AFTER}
            >
              <Chip.Group
                multiple
                value={stringSets.map(String)}
                onChange={(v) => v.length > 0 && onChange({ stringSets: v.map(Number).sort() })}
              >
                <Group gap={4} wrap="wrap" mt={6}>
                  {STRING_SET_LABELS.map((label, i) => (
                    <Chip
                      key={i}
                      value={String(i)}
                      size="xs"
                      radius="sm"
                      color="violet"
                      variant="light"
                      className="string-chip"
                      disabled={lastGroup && stringSets.includes(i)}
                    >
                      {label}
                    </Chip>
                  ))}
                </Group>
              </Chip.Group>
            </Input.Wrapper>
            <Input.Wrapper label="Triads on neck" size="xs">
              <SegmentedControl
                fullWidth
                size="xs"
                radius="md"
                value={triadView}
                onChange={(v) => onChange({ triadView: v as TriadView })}
                data={[
                  { value: 'current', label: 'This chord' },
                  { value: 'all', label: 'All chords' },
                ]}
                aria-label="Triads on neck"
              />
            </Input.Wrapper>
            {outside('Other notes of the key')}
          </Block>
        )}
      </MoreMenu>
    </Group>
  )
}
